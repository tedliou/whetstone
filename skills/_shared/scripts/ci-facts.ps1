# Usage: ci-facts.ps1 [base]
# Prints the GitHub facts that decide how fast and safe the PR gate is.
# Uses REST only (gh api). Always exits 0.
#   base      <branch>
#   required  <check name>           (one per required status check; none: -)
#   queue     yes|no                 (merge queue required on base)
#   settings  auto_merge=<b> delete_branch=<b> squash_title=<value>
#   workflow  <name> <median seconds> <failed>/<runs>   (last 20 completed pull_request runs each)
# Test hook: WHETSTONE_OFFLINE=1 prints only "gh skipped".
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

if ($env:WHETSTONE_OFFLINE) {
    Write-Output "gh`tskipped"
    exit 0
}
# gh api prints the error body on stdout when a call fails (404: no rules), so keep output only on success.
function Invoke-Api {
    $out = @(gh api @args 2>$null)
    if ($LASTEXITCODE -eq 0) { $out | Where-Object { $_ -ne '' } }
}
$base = ''
if ($args.Count -gt 0) { $base = [string]$args[0] }
if (-not $base) { $base = [string](Invoke-Api "repos/{owner}/{repo}" --jq .default_branch) }
$b = '-'
if ($base) { $b = $base }
Write-Output "base`t$b"

$types = @(Invoke-Api "repos/{owner}/{repo}/rules/branches/$base" --jq '.[].type')
$req = @()
$req += @(Invoke-Api "repos/{owner}/{repo}/rules/branches/$base" --jq '.[].parameters.required_status_checks[]?.context')
$req += @(Invoke-Api "repos/{owner}/{repo}/branches/$base/protection/required_status_checks" --jq '.contexts[]')
$req = @($req | ForEach-Object { [string]$_ })
if ($req.Count -gt 0) {
    $arr = [string[]]($req | Select-Object -Unique)
    [Array]::Sort($arr, [StringComparer]::Ordinal)
    foreach ($r in $arr) { Write-Output "required`t$r" }
} else {
    Write-Output "required`t-"
}
if ($types -contains 'merge_queue') { Write-Output "queue`tyes" } else { Write-Output "queue`tno" }

$s = [string](Invoke-Api "repos/{owner}/{repo}" --jq '[.allow_auto_merge, .delete_branch_on_merge, .squash_merge_commit_title] | @tsv')
if ($s) {
    $p = $s.Split("`t")
    Write-Output "settings`tauto_merge=$($p[0]) delete_branch=$($p[1]) squash_title=$($p[2])"
}

$order = New-Object System.Collections.Generic.List[string]
$dur = @{}
$fail = @{}
foreach ($line in @(Invoke-Api "repos/{owner}/{repo}/actions/runs?status=completed&event=pull_request&per_page=100" --jq '.workflow_runs[] | [.name, ((.updated_at | fromdateiso8601) - (.run_started_at | fromdateiso8601)), .conclusion] | @tsv')) {
    $c = ([string]$line).Split("`t")
    if ($c.Count -lt 3) { continue }
    $w = $c[0]
    if (-not $dur.ContainsKey($w)) { $order.Add($w); $dur[$w] = New-Object System.Collections.Generic.List[int]; $fail[$w] = 0 }
    if ($dur[$w].Count -ge 20) { continue }
    $dur[$w].Add([int]$c[1])
    if ($c[2] -eq 'failure') { $fail[$w] = $fail[$w] + 1 }
}
foreach ($w in $order) {
    $d = $dur[$w].ToArray()
    [Array]::Sort($d)
    $m = $d.Count
    $median = $d[[int][math]::Floor(($m + 1) / 2) - 1]
    Write-Output "workflow`t$w`t$median`t$($fail[$w])/$m"
}
exit 0
