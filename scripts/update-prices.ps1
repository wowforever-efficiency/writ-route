$ErrorActionPreference = 'Continue'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo
$log = Join-Path $PSScriptRoot 'update-prices.log'
$env:PYTHONIOENCODING = 'utf-8'
if ((Test-Path $log) -and (Get-Item $log).Length -gt 1MB) { Remove-Item $log }
function Write-Log($message) { "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $message" | Add-Content -Path $log -Encoding UTF8 }
$python = if (Get-Command py -ErrorAction SilentlyContinue) { 'py' } else { 'python' }

git pull --rebase --autostash --quiet origin main 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Log '저장소 받기 실패 (인터넷 연결이나 GitHub 로그인 확인)'; exit 1 }

$out = & $python update_supplies.py 2>&1
if ($LASTEXITCODE -ne 0) { Write-Log ("시세 수집 실패: " + (($out | Select-Object -Last 2) -join ' ')); exit 1 }

git add dist/supplies.json
git diff --cached --quiet
if ($LASTEXITCODE -eq 0) { Write-Log '바뀐 시세 없음'; exit 0 }

git -c user.name='writ-route bot' -c user.email='jaeho9905@users.noreply.github.com' commit --quiet -m 'supplies prices update (PC)'
git push --quiet origin main 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Log '올리기 실패 (GitHub 로그인 확인)'; exit 1 }
Write-Log '시세 갱신 완료'
