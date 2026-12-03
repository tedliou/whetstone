# Usage: context.ps1
# Prints gh, repo, base, branch, and ticket state. Always exits 0.
# Output format is documented in skills/_shared/scripts.md.
# GitHub calls use REST only (gh api), which works where GraphQL does not.
# Test hooks: WHETSTONE_OFFLINE=1 skips every gh call and reads merged PRs
# from $env:WHETSTONE_FIXTURES/merged-prs.tsv (base<TAB>head per line).
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# Counts values and returns "count<TAB>value" strings, most frequent first,
# ties in ordinal order, so the result matches `sort | uniq -c` under LC_ALL=C.
function Get-Ranked([string[]]$Values) {
    $counts = @{}
    $order = New-Object System.Collections.Generic.List[string]
    foreach ($v in $Values) {
        if (-not $counts.ContainsKey($v)) { $counts[$v] = 0; $order.Add($v) }
        $counts[$v] = $counts[$v] + 1
    }
    $keys = New-Object System.Collections.Generic.List[string]
    foreach ($v in $order) { $keys.Add((99999 - $counts[$v]).ToString('D5') + "`t" + $v) }
    $arr = $keys.ToArray()
    [Array]::Sort($arr, [StringComparer]::Ordinal)
    foreach ($k in $arr) {
        $v = $k.Substring(6)
        "$($counts[$v])`t$v"
    }
}

$offline = [bool]$env:WHETSTONE_OFFLINE
$ghOk = $false
$hasGh = [bool](Get-Command gh -ErrorAction SilentlyContinue)
if ($offline) {
    Write-Output "gh`tskipped"
} elseif (-not $hasGh) {
    Write-Output "gh`tmissing`tinstall from https://cli.github.com then run: gh auth login"
} else {
    $login = gh api user --jq .login 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $login) {
        Write-Output "gh`tnot-logged-in`trun: gh auth login"
    } else {
        Write-Output "gh`tok`t$login"
        $ghOk = $true
    }
}

$top = git rev-parse --show-toplevel 2>$null
if ($LASTEXITCODE -ne 0 -or -not $top) {
    Write-Output "git`tnot-a-repo"
    exit 0
}
Write-Output "git`tok`t$top"

$url = git remote get-url origin 2>$null
$default = git symbolic-ref --short -q refs/remotes/origin/HEAD 2>$null
if ($default) { $default = $default -replace '^origin/', '' }
if (-not $default -and $ghOk) {
    $default = gh api "repos/{owner}/{repo}" --jq .default_branch 2>$null
}
if (-not $url) {
    Write-Output "repo`tnone`tno origin remote"
} elseif ($url -match 'github\.com[:/](.+)$') {
    $slug = $Matches[1] -replace '\.git$', ''
    $d = '-'
    if ($default) { $d = $default }
    Write-Output "repo`t$slug`t$d"
} else {
    Write-Output "repo`tnot-github`t$url"
}

# Recent merged PRs show which branch PRs target and how branches are named.
$prs = @()
if ($offline) {
    $f = Join-Path ([string]$env:WHETSTONE_FIXTURES) 'merged-prs.tsv'
    if ($env:WHETSTONE_FIXTURES -and (Test-Path $f)) {
        $prs = @([System.IO.File]::ReadAllLines($f, [System.Text.Encoding]::UTF8) | Where-Object { $_ -ne '' })
    }
} elseif ($ghOk) {
    $prs = @(gh api "repos/{owner}/{repo}/pulls?state=closed&per_page=30" --jq '.[] | select(.merged_at) | [.base.ref, .head.ref] | @tsv' 2>$null | Where-Object { $_ -ne '' })
}
$base = $null
if ($prs.Count -gt 0) {
    $bases = @($prs | ForEach-Object { ($_ -split "`t")[0] })
    $base = (@(Get-Ranked $bases)[0] -split "`t")[1]
    Write-Output "base`t$base`tmerged-prs"
    $heads = @($prs | ForEach-Object { ($_ -split "`t")[1] } | Where-Object { $_ -and $_.Contains('/') } | ForEach-Object { $_.Substring(0, $_.IndexOf('/') + 1) })
    if ($heads.Count -gt 0) {
        @(Get-Ranked $heads) | Select-Object -First 3 | ForEach-Object {
            $p = $_ -split "`t"
            Write-Output "prefix`t$($p[1])`t$($p[0])/$($prs.Count)"
        }
    } else {
        Write-Output "prefix`t-"
    }
} elseif ($default) {
    $base = $default
    Write-Output "base`t$base`tdefault"
    Write-Output "prefix`t-"
} else {
    Write-Output "base`t-`t-"
    Write-Output "prefix`t-"
}

$branch = git branch --show-current
if (-not $branch) { $branch = 'detached' }
Write-Output "branch`t$branch"

$status = @(git status --porcelain -uall)
Write-Output "changes`t$($status.Count)"

# Tickets done on this branch: "Refs: T<n>" commits after the spec's opening
# commit ("chore: open <branch>", made by pr open), so no base guess is involved.
# First parent only: commits merged in from base or a lower stack layer carry
# their own Refs, which are not this spec's tickets.
# When the bottom of a stack merges, GitHub rebases the layers above and drops
# the empty opening commit. Then count the commits no other origin branch has,
# leaving out branches that contain HEAD (the layers above this one).
$doneIds = '-'
$openSha = $null
if ($branch -ne 'detached') {
    foreach ($l in @(git log --format='%H %s' -F --grep="chore: open $branch" HEAD 2>$null)) {
        if ($l.Length -gt 41 -and $l.Substring(41) -ceq "chore: open $branch") { $openSha = $l.Substring(0, 40); break }
    }
}
$ids = @()
if ($openSha) {
    $ids = @(git log --first-parent --format='%(trailers:key=Refs,valueonly)' "$openSha..HEAD" | Where-Object { $_ -cmatch '^T[0-9]+$' } | Select-Object -Unique)
} elseif ($branch -ne 'detached' -and $branch -ne $base) {
    $others = @()
    foreach ($r in @(git for-each-ref --format='%(refname)' refs/remotes/origin)) {
        if ($r -eq 'refs/remotes/origin/HEAD' -or $r -eq "refs/remotes/origin/$branch") { continue }
        git merge-base --is-ancestor HEAD $r 2>$null
        if ($LASTEXITCODE -eq 0) { continue }
        $others += $r
    }
    if ($others.Count -gt 0) {
        $ids = @(git log --first-parent --format='%(trailers:key=Refs,valueonly)' HEAD --not @others | Where-Object { $_ -cmatch '^T[0-9]+$' } | Select-Object -Unique)
    }
}
if ($ids.Count -gt 0) {
    $a = [string[]]$ids
    [Array]::Sort($a, [StringComparer]::Ordinal)
    $doneIds = $a -join ','
}
Write-Output "done`t$doneIds"
exit 0
