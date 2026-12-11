$script = Join-Path $PSScriptRoot 'update-prices.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 30)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
Register-ScheduledTask -TaskName 'writ-route price update' -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
Write-Host ''
Write-Host '등록했습니다. 컴퓨터가 켜져 있는 동안 30분마다 보급품 시세를 갱신합니다.' -ForegroundColor Green
Write-Host '지금 한 번 실행해서 확인합니다...'
& $script
Write-Host ''
Get-Content (Join-Path $PSScriptRoot 'update-prices.log') -Tail 3 -Encoding UTF8
Write-Host ''
Read-Host '엔터를 누르면 창이 닫힙니다'
