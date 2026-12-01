# Usage: ci-wait.ps1 <pr-number>
# Waits until every workflow run and check run on the PR's head commit has
# finished (never reporting a pass in the first 30 seconds, while checks are
# still being created), then
# prints one result line. Uses REST only (gh api). Exits 1 only on a bad
# argument; otherwise exits 0 with:
#   ci pass <seconds>
#   ci fail <check name> <url>      (one line per failed check)
#   ci none                         (no checks appeared within 2 minutes)
#   ci conflict                     (merge conflict: pull_request CI cannot run)
#   ci timeout <seconds>
# Test hook: WHETSTONE_OFFLINE=1 reads $env:WHETSTONE_FIXTURES/ci-pr.tsv
# (sha, mergeable_state) and ci-runs.tsv (name, status, conclusion, url)
# once instead of polling.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$pr = ''
$limit = 30
if ($args.Count -gt 0) { $pr = [string]$args[0] }
if ($pr -notmatch '^[0-9]+$') {
    Write-Output "error`tusage: ci-wait <pr-number>"
    exit 1
}
$start = Get-Date
$offline = [bool]$env:WHETSTONE_OFFLINE
$wf = @()
while ($true) {
    $elapsed = [int]((Get-Date) - $start).TotalSeconds
    if ($offline) {
        $info = ([System.IO.File]::ReadAllText((Join-Path $env:WHETSTONE_FIXTURES 'ci-pr.tsv'))).Replace("`r", '').Trim()
        $runs = @([System.IO.File]::ReadAllLines((Join-Path $env:WHETSTONE_FIXTURES 'ci-runs.tsv')) | Where-Object { $_ -ne '' })
    } else {
        $info = [string](gh api "repos/{owner}/{repo}/pulls/$pr" --jq '[.head.sha, .mergeable_state] | @tsv' 2>$null)
        $sha = $info.Split("`t")[0]
        $runs = @()
        $wf = @()
        if ($sha) {
            $runs = @(gh api "repos/{owner}/{repo}/commits/$sha/check-runs?per_page=100" --jq '.check_runs[] | [.name, .status, .conclusion, .html_url] | @tsv' 2>$null | Where-Object { $_ -ne '' })
            # Workflow runs appear before their jobs' check runs do; wait for them too.
            $wf = @(gh api "repos/{owner}/{repo}/actions/runs?head_sha=$sha&per_page=100" --jq '.workflow_runs[].status' 2>$null | Where-Object { $_ -ne '' })
        }
    }
    $parts = $info.Split("`t")
    $state = ''
    if ($parts.Count -gt 1) { $state = $parts[1] }
    if ($state -eq 'dirty') {
        Write-Output "ci`tconflict"
        exit 0
    }
    $pending = @($runs | Where-Object { ($_.Split("`t"))[1] -ne 'completed' })
    $wfPending = @($wf | Where-Object { $_ -ne 'completed' })
    $settled = $offline -or ($elapsed -ge 30)
    if ($settled -and $runs.Count -gt 0 -and $pending.Count -eq 0 -and $wfPending.Count -eq 0) {
        $failed = @($runs | Where-Object { ($_.Split("`t"))[2] -match '^(failure|timed_out|cancelled|action_required|startup_failure)$' })
        if ($failed.Count -gt 0) {
            foreach ($f in $failed) {
                $c = $f.Split("`t")
                Write-Output "ci`tfail`t$($c[0])`t$($c[3])"
            }
        } else {
            Write-Output "ci`tpass`t$elapsed"
        }
        exit 0
    }
    if ($runs.Count -eq 0 -and $elapsed -ge 120) {
        Write-Output "ci`tnone"
        exit 0
    }
    if ($elapsed -ge ($limit * 60) -or $offline) {
        Write-Output "ci`ttimeout`t$elapsed"
        exit 0
    }
    Start-Sleep -Seconds 15
}
