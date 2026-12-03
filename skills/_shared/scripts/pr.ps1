# The one place whetstone reads and writes pull requests. A spec lives in its
# draft PR: the title is the spec's "# " heading, the body is the rest of the
# spec, then the notes deliver adds after a "<!-- whetstone:notes -->" line.
#
# Usage (markdown arrives on stdin where noted):
#   pr.ps1 open <branch> <base> [proposal]
#                                  spec on stdin; empty commit on origin/<base>, push, draft PR;
#                                  "proposal" adds the label that holds it out of the queue
#   pr.ps1 queue                   open draft spec PRs without the proposal label, oldest first
#   pr.ps1 view <branch|number>    prints the PR line, then the spec
#   pr.ps1 edit <number>           spec on stdin; replaces the spec, keeps the notes
#   pr.ps1 notes <number>          notes on stdin; replaces the notes, keeps the spec
#   pr.ps1 ready <number>          marks the PR ready for review
#   pr.ps1 stack                   prints whether GitHub's native stacked PRs work here
#   pr.ps1 stack <n> <n> [<n>]     links 2 or 3 PRs, bottom first, into a native stack
#   pr.ps1 restack <number>        merges each stack layer below into the one above,
#                                  from this PR up; aligns local branches with origin
# Output: "pr <number> <state> <base> <head> <url>", state one of draft, open,
# merged, closed; "pr none" when view finds nothing. Errors: "error <how to fix>",
# exit 1. GitHub calls are REST (gh api) only, except ready, which tries
# gh pr ready and then the REST route Claude Code cloud sessions offer.
# restack never rebases and never force-pushes: it merges and pushes normally.
# Test hook: WHETSTONE_OFFLINE=1 makes open, edit, notes, ready, and stack print
# what they would do, view read $env:WHETSTONE_FIXTURES/pr-view.tsv and pr-body.md,
# and restack read PRs from $env:WHETSTONE_FIXTURES/stack-prs.tsv (number, state,
# base, head) while still running git against origin.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = New-Object System.Text.UTF8Encoding $false

$marker = '<!-- whetstone:notes -->'
$offline = [bool]$env:WHETSTONE_OFFLINE
$cmd = ''
$arg = ''
$arg3 = ''
if ($args.Count -gt 0) { $cmd = [string]$args[0] }
if ($args.Count -gt 1) { $arg = [string]$args[1] }
if ($args.Count -gt 2) { $arg3 = [string]$args[2] }
$arg4 = ''
if ($args.Count -gt 3) { $arg4 = [string]$args[3] }

function Exit-WithError([string]$Message) {
    Write-Output "error`t$Message"
    exit 1
}
function Join-Line($Out) { return (($Out | Out-String).Replace("`r", '').Replace("`n", ' ').Trim()) }
# Splits text into lines without BOM or CR, blank lines trimmed at both ends.
function Get-Line([string]$Text) {
    if ($Text.Length -gt 0 -and [int]$Text[0] -eq 0xFEFF) { $Text = $Text.Substring(1) }
    $lines = @($Text.Replace("`r", '') -split "`n")
    $s = 0
    while ($s -lt $lines.Count -and $lines[$s] -match '^[ \t]*$') { $s++ }
    $e = $lines.Count - 1
    while ($e -ge $s -and $lines[$e] -match '^[ \t]*$') { $e-- }
    if ($e -lt $s) { return @() }
    return @($lines[$s..$e])
}
function Read-Stdin {
    $reader = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), (New-Object System.Text.UTF8Encoding $false))
    return @(Get-Line $reader.ReadToEnd())
}
# Splits spec lines into the title and the body lines after the "# " heading.
function Split-Spec([string[]]$Lines) {
    $at = -1
    for ($i = 0; $i -lt $Lines.Count; $i++) { if ($Lines[$i].StartsWith('# ')) { $at = $i; break } }
    if ($at -lt 0) { Exit-WithError 'the spec has no "# " title line' }
    $rest = @()
    if ($at + 1 -lt $Lines.Count) { $rest = @($Lines[($at + 1)..($Lines.Count - 1)]) }
    return @{ Title = $Lines[$at].Substring(2); Body = @(Get-Line ($rest -join "`n")) }
}
# The lines of a body before the notes marker, and after it.
function Get-SpecPart([string[]]$Lines) {
    $out = @()
    foreach ($l in $Lines) { if ($l -eq $marker) { break }; $out += $l }
    return @(Get-Line ($out -join "`n"))
}
function Get-NotesPart([string[]]$Lines) {
    $out = @()
    $f = $false
    foreach ($l in $Lines) { if ($f) { $out += $l }; if ($l -eq $marker) { $f = $true } }
    return @(Get-Line ($out -join "`n"))
}
function Get-PrLine([string]$Num) {
    $raw = [string](gh api "repos/{owner}/{repo}/pulls/$Num" --jq '[.number, .state, .draft, .merged_at, .base.ref, .head.ref, .html_url] | @tsv' 2>$null)
    if (-not $raw) { return '' }
    $f = $raw.Split("`t")
    $s = $f[1]
    if ($f[3] -ne '') { $s = 'merged' } elseif ($s -eq 'open' -and $f[2] -eq 'true') { $s = 'draft' }
    return "pr`t$($f[0])`t$s`t$($f[4])`t$($f[5])`t$($f[6])"
}
function Get-Body([string]$Num) {
    $b = @(gh api "repos/{owner}/{repo}/pulls/$Num" --jq '.body // empty' 2>$null)
    return @(($b -join "`n").Replace("`r", '') -split "`n")
}
function Send-Pr([string]$Num, [string]$Title, [string]$Body) {
    $out = ($Body + "`n") | gh api -X PATCH "repos/{owner}/{repo}/pulls/$Num" -f "title=$Title" -F 'body=@-' --jq .number 2>&1
    if ($LASTEXITCODE -ne 0) { Exit-WithError "updating PR $Num failed: $(Join-Line $out)" }
    Write-Output (Get-PrLine $Num)
}
function Assert-Number {
    if ($arg -notmatch '^[0-9]+$') { Exit-WithError "usage: pr $cmd <number>" }
}
$apiVersion = 'X-GitHub-Api-Version: 2026-03-10'
# Open PRs as "number<TAB>state<TAB>base<TAB>head" lines. $Query: number, base=<b>, or head=<b>.
function Get-PrRow([string]$Query) {
    if ($offline) {
        $f = Join-Path $env:WHETSTONE_FIXTURES 'stack-prs.tsv'
        if (-not (Test-Path $f)) { return @() }
        $out = @()
        foreach ($l in @(([System.IO.File]::ReadAllText($f)).Replace("`r", '') -split "`n")) {
            if (-not $l) { continue }
            $p = $l.Split("`t")
            if ($Query.StartsWith('base=')) {
                if ($p[1] -eq 'open' -and $p[2] -eq $Query.Substring(5)) { $out += $l }
            } elseif ($Query.StartsWith('head=')) {
                if ($p[1] -eq 'open' -and $p[3] -eq $Query.Substring(5)) { $out += $l }
            } elseif ($p[0] -eq $Query) { $out += $l }
        }
        return $out
    }
    $jq = '[.number, .state, .base.ref, .head.ref] | @tsv'
    if ($Query.StartsWith('base=')) {
        return @(gh api "repos/{owner}/{repo}/pulls?state=open&per_page=100&base=$($Query.Substring(5))" --jq ".[] | $jq" 2>$null)
    }
    if ($Query.StartsWith('head=')) {
        return @(gh api "repos/{owner}/{repo}/pulls?state=open&per_page=100&head={owner}:$($Query.Substring(5))" --jq ".[] | $jq" 2>$null)
    }
    return @(gh api "repos/{owner}/{repo}/pulls/$Query" --jq $jq 2>$null)
}
# Commits on local branch $B that origin never had: not reachable from any value
# its remote-tracking ref has held (the reflog), so a rewrite on GitHub is not one.
function Get-Unpushed([string]$B) {
    $seen = @(git reflog show --format=%H "refs/remotes/origin/$B" 2>$null)
    $seen += @(git rev-parse -q --verify "refs/remotes/origin/$B" 2>$null)
    $seen = @($seen | Where-Object { $_ })
    $list = @(git rev-list "refs/heads/$B" --not @seen 2>$null)
    if ($list.Count -gt 0) { return [string]$list[0] }
    return ''
}
function Get-Branch { return [string](git branch --show-current) }

switch ($cmd) {
    'open' {
        $branch = $arg
        $base = $arg3
        $label = $arg4
        if (-not $branch -or -not $base) { Exit-WithError 'usage: pr open <branch> <base> [proposal], with the spec on stdin' }
        if ($label -and $label -ne 'proposal') { Exit-WithError 'the only label pr open adds is proposal' }
        $spec = Split-Spec (Read-Stdin)
        if ($offline) {
            $l = '-'
            if ($label) { $l = $label }
            Write-Output "would`topen`t$branch`t$base`t$l`t$($spec.Title)"
            Write-Output 'body'
            foreach ($l in $spec.Body) { Write-Output $l }
            exit 0
        }
        $out = git fetch -q origin $base 2>&1
        if ($LASTEXITCODE -ne 0) { Exit-WithError "git fetch origin $base failed: $(Join-Line $out)" }
        git ls-remote --exit-code --heads origin $branch 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { Exit-WithError "branch $branch already exists on origin; pick another slug or use pr view" }
        # An empty commit lets GitHub open the PR before any work exists, without a checkout.
        $sha = git commit-tree "origin/$base^{tree}" -p "origin/$base" -m "chore: open $branch"
        if ($LASTEXITCODE -ne 0) { Exit-WithError 'git commit-tree failed' }
        $out = git push -q origin "${sha}:refs/heads/$branch" 2>&1
        if ($LASTEXITCODE -ne 0) { Exit-WithError "git push failed: $(Join-Line $out)" }
        $num = (($spec.Body -join "`n") + "`n") | gh api "repos/{owner}/{repo}/pulls" -f "title=$($spec.Title)" -f "head=$branch" -f "base=$base" -F draft=true -F 'body=@-' --jq .number 2>&1
        if ($LASTEXITCODE -ne 0) { Exit-WithError "creating the PR failed: $(Join-Line $num)" }
        $num = ([string]$num).Trim()
        if ($label) {
            $out = gh api "repos/{owner}/{repo}/issues/$num/labels" -f "labels[]=$label" 2>&1
            if ($LASTEXITCODE -ne 0) { Exit-WithError "PR $num opened, but adding the $label label failed: $(Join-Line $out)" }
        }
        Write-Output (Get-PrLine $num)
    }
    'queue' {
        if ($offline) { Write-Output "would`tqueue"; exit 0 }
        # A spec PR is a draft whose body has a Tickets section; the proposal label holds it back.
        $nums = @(gh api "repos/{owner}/{repo}/pulls?state=open&per_page=100" --jq '.[] | select(.draft) | .number' 2>$null | ForEach-Object { [int]$_ } | Sort-Object)
        foreach ($n in $nums) {
            $labels = @(gh api "repos/{owner}/{repo}/issues/$n/labels" --jq '.[].name' 2>$null)
            if ($labels -contains 'proposal') { continue }
            $body = Get-Body ([string]$n)
            if (-not ($body | Where-Object { $_ -cmatch '^## Tickets' })) { continue }
            Write-Output (Get-PrLine ([string]$n))
        }
    }
    'view' {
        if (-not $arg) { Exit-WithError 'usage: pr view <branch|number>' }
        if ($offline) {
            $f = ([System.IO.File]::ReadAllText((Join-Path $env:WHETSTONE_FIXTURES 'pr-view.tsv'))).Replace("`r", '').Trim().Split("`t")
            Write-Output "pr`t$($f[0])`t$($f[1])`t$($f[2])`t$($f[3])`t$($f[4])"
            $title = $f[5]
            $full = @(([System.IO.File]::ReadAllText((Join-Path $env:WHETSTONE_FIXTURES 'pr-body.md'))).Replace("`r", '') -split "`n")
        } else {
            $num = $arg
            if ($arg -notmatch '^[0-9]+$') { $num = [string](gh api "repos/{owner}/{repo}/pulls?state=all&head={owner}:$arg" --jq '.[0].number // empty' 2>$null) }
            if (-not $num) { Write-Output "pr`tnone"; exit 0 }
            $line = Get-PrLine $num
            if (-not $line) { Write-Output "pr`tnone"; exit 0 }
            Write-Output $line
            $title = [string](gh api "repos/{owner}/{repo}/pulls/$num" --jq .title 2>$null)
            $full = Get-Body $num
        }
        Write-Output "# $title"
        Write-Output ''
        foreach ($l in (Get-SpecPart $full)) { Write-Output $l }
    }
    'edit' {
        Assert-Number
        $spec = Split-Spec (Read-Stdin)
        if ($offline) {
            Write-Output "would`tedit`t$arg`t$($spec.Title)"
            Write-Output 'body'
            foreach ($l in $spec.Body) { Write-Output $l }
            exit 0
        }
        $notes = Get-NotesPart (Get-Body $arg)
        $body = $spec.Body -join "`n"
        if ($notes.Count -gt 0) { $body = $body + "`n`n$marker`n" + ($notes -join "`n") }
        Send-Pr $arg $spec.Title $body
    }
    'notes' {
        Assert-Number
        $notes = Read-Stdin
        if ($offline) {
            Write-Output "would`tnotes`t$arg"
            Write-Output 'notes'
            foreach ($l in $notes) { Write-Output $l }
            exit 0
        }
        $title = [string](gh api "repos/{owner}/{repo}/pulls/$arg" --jq .title 2>$null)
        if ($LASTEXITCODE -ne 0) { Exit-WithError "cannot read PR $arg" }
        $spec = Get-SpecPart (Get-Body $arg)
        Send-Pr $arg $title (($spec -join "`n") + "`n`n$marker`n" + ($notes -join "`n"))
    }
    'ready' {
        Assert-Number
        if ($offline) { Write-Output "would`tready`t$arg"; exit 0 }
        $out = gh pr ready $arg 2>&1
        if ($LASTEXITCODE -ne 0) {
            if ((Join-Line $out) -match 'GraphQL') {
                $out = gh api -X POST "repos/{owner}/{repo}/pulls/$arg/ccr/ready_for_review" 2>&1
                if ($LASTEXITCODE -ne 0) { Exit-WithError "marking PR $arg ready failed: $(Join-Line $out)" }
            } else {
                Exit-WithError "marking PR $arg ready failed: $(Join-Line $out)"
            }
        }
        Write-Output (Get-PrLine $arg)
    }
    'stack' {
        $nums = @()
        if ($args.Count -gt 1) { $nums = @($args[1..($args.Count - 1)] | ForEach-Object { [string]$_ }) }
        if ($nums.Count -eq 0) {
            if ($offline) { Write-Output "would`tstack`tcheck"; exit 0 }
            $out = gh api -H $apiVersion "repos/{owner}/{repo}/stacks?per_page=1" 2>&1
            if ($LASTEXITCODE -eq 0) { Write-Output "stack`tavailable" } else { Write-Output "stack`tunavailable`t$(Join-Line $out)" }
            exit 0
        }
        if ($nums.Count -lt 2 -or $nums.Count -gt 3) { Exit-WithError 'a stack has 2 or 3 PRs: pr stack <bottom> <next> [<top>]' }
        foreach ($n in $nums) { if ($n -notmatch '^[0-9]+$') { Exit-WithError 'usage: pr stack <bottom> <next> [<top>], PR numbers' } }
        $list = $nums -join ','
        if ($offline) { Write-Output "would`tstack`t$list"; exit 0 }
        $out = ('{"pull_requests":[' + $list + ']}' + "`n") | gh api -X POST -H $apiVersion "repos/{owner}/{repo}/stacks" --input - --jq .number 2>&1
        if ($LASTEXITCODE -ne 0) { Exit-WithError "linking the stack failed: $(Join-Line $out). Each PR's base must be the head branch of the one before it" }
        Write-Output "stack`t$(Join-Line $out)`t$list"
    }
    'restack' {
        Assert-Number
        if (@(git status --porcelain).Count -gt 0) { Exit-WithError 'the worktree has uncommitted changes; commit or stash them first' }
        $first = @(Get-PrRow $arg)
        if ($first.Count -eq 0) { Exit-WithError "cannot read PR $arg" }
        $first = [string]$first[0]
        if ($first.Split("`t")[1] -ne 'open') { Exit-WithError "PR $arg is not open" }
        $lower = $first.Split("`t")[2]
        # PR $arg merges its base only when that base is another open PR's head.
        if (@(Get-PrRow "head=$lower").Count -eq 0) { $lower = '' }
        # The chain from PR $arg up: each next PR targets the head of the one before.
        $chain = @($first)
        $head = $first.Split("`t")[3]
        while ($true) {
            $above = @(Get-PrRow "base=$head")
            if ($above.Count -eq 0) { break }
            if ($above.Count -gt 1) { Exit-WithError "more than one open PR targets $head; a stack is a straight chain" }
            $chain += [string]$above[0]
            $head = ([string]$above[0]).Split("`t")[3]
        }
        $branches = @($chain | ForEach-Object { $_.Split("`t")[3] })
        # The first PR's base too, so context's done can tell its commits apart.
        $fetch = @($first.Split("`t")[2])
        $fetch += $branches
        $out = git fetch -q origin @fetch 2>&1
        if ($LASTEXITCODE -ne 0) { Exit-WithError "git fetch failed: $(Join-Line $out)" }
        $orig = Get-Branch
        if (-not $orig) { $orig = [string](git rev-parse HEAD) }
        # Align each local branch with origin unless it holds commits origin never had.
        # Check every branch first, so an error changes nothing.
        foreach ($b in $branches) {
            git rev-parse -q --verify "refs/heads/$b" 2>$null | Out-Null
            if ($LASTEXITCODE -ne 0) { continue }
            if (Get-Unpushed $b) { Exit-WithError "local $b has commits that were never pushed; push them, then run restack again" }
        }
        $synced = @()
        foreach ($b in $branches) {
            git rev-parse -q --verify "refs/heads/$b" 2>$null | Out-Null
            if ($LASTEXITCODE -ne 0) {
                git branch -q $b "origin/$b" 2>$null
                if ($LASTEXITCODE -ne 0) { Exit-WithError "cannot create local branch $b" }
                continue
            }
            if ([string](git rev-parse "refs/heads/$b") -eq [string](git rev-parse "origin/$b")) { continue }
            if ($b -eq (Get-Branch)) {
                git reset -q --hard "origin/$b" 2>$null
                if ($LASTEXITCODE -ne 0) { Exit-WithError "cannot align $b with origin" }
            } else {
                $out = git branch -f $b "origin/$b" 2>&1
                if ($LASTEXITCODE -ne 0) { Exit-WithError "cannot align $b with origin, probably checked out in another worktree: $(Join-Line $out)" }
            }
            $synced += $b
        }
        # Merge each layer's lower branch into it, bottom up, and push normally.
        function Restore-Branch {
            if ((Get-Branch) -ne $orig) {
                git switch -q $orig 2>$null
                if ($LASTEXITCODE -ne 0) { git checkout -q $orig 2>$null }
            }
        }
        foreach ($line in $chain) {
            $p = $line.Split("`t")
            $num = $p[0]; $base = $p[2]; $b = $p[3]
            $result = 'none'
            if ($synced -contains $b) { $result = 'synced' }
            if ($num -ne $arg -or $lower) {
                git merge-base --is-ancestor "origin/$base" "refs/heads/$b" 2>$null
                if ($LASTEXITCODE -ne 0) {
                    $out = git switch -q $b 2>&1
                    if ($LASTEXITCODE -ne 0) { Restore-Branch; Exit-WithError "cannot switch to $b, probably checked out in another worktree: $(Join-Line $out)" }
                    $out = git merge -q --no-edit -m "chore(stack): merge $base" "origin/$base" 2>&1
                    if ($LASTEXITCODE -ne 0) {
                        $files = (@(git diff --name-only --diff-filter=U) -join ' ').Trim()
                        git merge --abort 2>$null
                        Restore-Branch
                        if (-not $files) { Exit-WithError "merging $base into $b failed: $(Join-Line $out)" }
                        Write-Output "restack`t$num`tconflict`t$files"
                        exit 0
                    }
                    $out = git push -q origin $b 2>&1
                    if ($LASTEXITCODE -ne 0) { Restore-Branch; Exit-WithError "git push $b failed: $(Join-Line $out)" }
                    $result = "merged`t$([string](git rev-parse --short=7 HEAD))"
                }
            }
            Write-Output "restack`t$num`t$result"
        }
        Restore-Branch
    }
    default { Exit-WithError 'usage: pr open|view|edit|notes|ready|queue|stack|restack ...' }
}
exit 0
