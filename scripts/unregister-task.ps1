Unregister-ScheduledTask -TaskName 'writ-route price update' -Confirm:$false
Write-Host '자동 갱신을 껐습니다.' -ForegroundColor Yellow
Read-Host '엔터를 누르면 창이 닫힙니다'
