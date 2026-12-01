# Usage: localdir.ps1 <path>
# Creates <main worktree>/.local/<path> and keeps .local/ out of version
# control through .git/info/exclude. <path> is lowercase kebab-case segments
# joined by "/", for example specs/csv-export.
# Prints the directory and the exclude state. Exits 1 with an error line on
# bad input or outside a non-bare git repo.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$sub = ''
if ($args.Count -gt 0) { $sub = [string]$args[0] }
if ($sub -cnotmatch '^[a-z0-9][a-z0-9-]*(/[a-z0-9][a-z0-9-]*)*$') {
    Write-Output "error`tusage: localdir <path>, lowercase kebab-case segments such as specs/csv-export"
    exit 1
}
git rev-parse --git-dir 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Output "error`tnot a git repository; run from inside the project"
    exit 1
}
$main = $null
$bare = $false
foreach ($line in @(git worktree list --porcelain)) {
    if ($line -eq '') { break }
    if ($line.StartsWith('worktree ') -and -not $main) { $main = $line.Substring(9) }
    if ($line -eq 'bare') { $bare = $true }
}
if ($bare -or -not $main) {
    Write-Output "error`tbare repository; run from a repo with a main worktree"
    exit 1
}

$dir = "$main/.local/$sub"
if (Test-Path $dir -PathType Container) {
    Write-Output "dir`t$dir`texists"
} else {
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
    Write-Output "dir`t$dir`tcreated"
}

$common = git rev-parse --git-common-dir
if (-not [System.IO.Path]::IsPathRooted($common)) { $common = Join-Path (Get-Location).Path $common }
$exclude = "$common/info/exclude"
$present = $false
if (Test-Path $exclude -PathType Leaf) {
    foreach ($line in [System.IO.File]::ReadAllLines($exclude)) {
        if ($line -cmatch '^/?\.local/?$') { $present = $true }
    }
}
if ($present) {
    Write-Output "exclude`tpresent"
} else {
    New-Item -ItemType Directory -Path "$common/info" -Force | Out-Null
    $prefix = ''
    if (Test-Path $exclude -PathType Leaf) {
        $text = [System.IO.File]::ReadAllText($exclude)
        if ($text.Length -gt 0 -and -not $text.EndsWith("`n")) { $prefix = "`n" }
    }
    [System.IO.File]::AppendAllText($exclude, "$prefix/.local/`n", (New-Object System.Text.UTF8Encoding $false))
    Write-Output "exclude`tadded"
}
exit 0
