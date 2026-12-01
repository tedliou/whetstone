# Usage: pr-sync.ps1 <slug> [base] [-]
# Pushes the current branch and makes its GitHub PR match the spec:
# title = the spec's "# " heading, body = the rest of spec.md, then the notes
# read from stdin when the third argument is "-", then a folded copy of
# tickets.md. Updates the open PR for this branch, or creates a draft PR into
# <base> when there is none.
# Exits 1 with an error line when something is missing or a command fails.
# Test hook: WHETSTONE_OFFLINE=1 prints what it would do and the body
# instead of calling git push or gh.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = New-Object System.Text.UTF8Encoding $false

$slug = ''
$base = ''
if ($args.Count -gt 0) { $slug = [string]$args[0] }
$fromStdin = ''
if ($args.Count -gt 1) { $base = [string]$args[1] }
if ($args.Count -gt 2) { $fromStdin = [string]$args[2] }
if ($base -eq '-') { $base = '' }
if (-not $slug) {
    Write-Output "error`tusage: pr-sync <slug> [base] [-]"
    exit 1
}
$main = $null
$bare = $false
foreach ($line in @(git worktree list --porcelain 2>$null)) {
    if ($line -eq '') { break }
    if ($line.StartsWith('worktree ') -and -not $main) { $main = $line.Substring(9) }
    if ($line -eq 'bare') { $bare = $true }
}
if ($bare) { $main = $null }
$dir = "$main/.local/specs/$slug"
if (-not $main -or -not (Test-Path "$dir/spec.md" -PathType Leaf)) {
    Write-Output "error`tno spec at $dir/spec.md; run specify first"
    exit 1
}

# Reads a file as lines without BOM or CR, blank lines trimmed at both ends.
function Get-Trimmed([string]$Path) {
    if ($Path -eq '-') {
        $reader = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), (New-Object System.Text.UTF8Encoding $false))
        $text = $reader.ReadToEnd()
        if ($text.Length -gt 0 -and [int]$text[0] -eq 0xFEFF) { $text = $text.Substring(1) }
    } else {
        $text = [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
    }
    $lines = @($text.Replace("`r", '') -split "`n")
    $s = 0
    while ($s -lt $lines.Count -and $lines[$s] -match '^[ \t]*$') { $s++ }
    $e = $lines.Count - 1
    while ($e -ge $s -and $lines[$e] -match '^[ \t]*$') { $e-- }
    if ($e -lt $s) { return @() }
    return @($lines[$s..$e])
}

$spec = @(Get-Trimmed "$dir/spec.md")
$title = $null
$titleAt = -1
for ($i = 0; $i -lt $spec.Count; $i++) {
    if ($spec[$i].StartsWith('# ')) { $title = $spec[$i].Substring(2); $titleAt = $i; break }
}
if (-not $title) {
    Write-Output "error`t$dir/spec.md has no `"# `" title line"
    exit 1
}
$rest = @()
if ($titleAt + 1 -lt $spec.Count) { $rest = @($spec[($titleAt + 1)..($spec.Count - 1)]) }
$s = 0
while ($s -lt $rest.Count -and $rest[$s] -match '^[ \t]*$') { $s++ }
$bodyLines = @()
if ($s -lt $rest.Count) { $bodyLines = @($rest[$s..($rest.Count - 1)]) }
if ($fromStdin -eq '-') {
    $notes = @(Get-Trimmed '-')
    if ($notes.Count -gt 0) { $bodyLines = $bodyLines + @('', '<!-- whetstone:notes -->') + $notes }
}
# tickets.md goes last, folded, so pr-restore can rebuild the spec folder.
if (Test-Path "$dir/tickets.md" -PathType Leaf) {
    $tickets = @(Get-Trimmed "$dir/tickets.md")
    if ($tickets.Count -gt 0) {
        $bodyLines = $bodyLines + @('', '<!-- whetstone:tickets -->', '<details>', '<summary>Tickets</summary>', '') + $tickets + @('', '</details>')
    }
}
$body = ($bodyLines -join "`n") + "`n"

$branch = git branch --show-current
if (-not $branch) {
    Write-Output "error`tdetached HEAD; switch to the spec branch first"
    exit 1
}

if ($env:WHETSTONE_OFFLINE) {
    if (-not $base) {
        Write-Output "error`tno open PR for $branch; pass the base branch to create one"
        exit 1
    }
    Write-Output "would`tpush`t$branch"
    Write-Output "would`tcreate`t$base`t$title"
    Write-Output 'body'
    foreach ($l in $bodyLines) { Write-Output $l }
    exit 0
}

# REST only (gh api), so it also works where GitHub's GraphQL API is not reachable.
$open = gh api "repos/{owner}/{repo}/pulls?state=open&head={owner}:$branch" --jq '.[0] | select(.) | [.number, .html_url] | @tsv' 2>$null
$num = $null
$url = $null
if ($open) { $parts = ([string]$open).Split("`t"); $num = $parts[0]; $url = $parts[1] }
if (-not $open -and -not $base) {
    Write-Output "error`tno open PR for $branch; pass the base branch to create one"
    exit 1
}
$out = git push -q -u origin $branch 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Output "error`tgit push failed: $(($out | Out-String).Replace("`r", '').Replace("`n", ' ').Trim())"
    exit 1
}
if ($open) {
    $out = $body | gh api -X PATCH "repos/{owner}/{repo}/pulls/$num" -f "title=$title" -F 'body=@-' --jq .html_url 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-Output "error`tupdating the PR failed: $(($out | Out-String).Replace("`r", '').Replace("`n", ' ').Trim())"
        exit 1
    }
    Write-Output "pr`tupdated`t$url"
} else {
    $out = $body | gh api "repos/{owner}/{repo}/pulls" -f "title=$title" -f "head=$branch" -f "base=$base" -F draft=true -F 'body=@-' --jq .html_url 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-Output "error`tcreating the PR failed: $(($out | Out-String).Replace("`r", '').Replace("`n", ' ').Trim())"
        exit 1
    }
    Write-Output "pr`tcreated`t$(($out | Out-String).Trim())"
}
exit 0
