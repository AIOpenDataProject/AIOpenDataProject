param([switch]$Stop, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$appRoot = $PSScriptRoot
$appRuntime = Join-Path $appRoot '.runtime'
New-Item -ItemType Directory -Path $appRuntime -Force | Out-Null
$tunnelExe = Join-Path $appRoot 'tools\cloudflared.exe'
$tunnelPidFile = Join-Path $appRuntime 'tunnel.pid'
$tunnelUrlFile = Join-Path $appRuntime 'public-url.txt'
$existingTunnel = $null
if (Test-Path -LiteralPath $tunnelPidFile) {
    $savedTunnelId = [int](Get-Content -LiteralPath $tunnelPidFile -Raw)
    $existingTunnel = Get-Process -Id $savedTunnelId -ErrorAction SilentlyContinue
    if ($existingTunnel -and $existingTunnel.Path -ne $tunnelExe) { $existingTunnel = $null }
}
if ($Stop) {
    if ($existingTunnel) { Stop-Process -Id $existingTunnel.Id }
    Write-Host 'Public tunnel stopped. Local server and database remain running.'
    exit
}
if (!(Test-Path -LiteralPath (Join-Path $appRoot 'frontend\dist\index.html'))) { throw 'React build is missing. Run build_frontend.bat first.' }
try { $appHealth = Invoke-RestMethod 'http://127.0.0.1:8001/api/health' -TimeoutSec 2 } catch { $appHealth = $null }
if ($appHealth -and $appHealth.app_variant -ne 'final-integrated') { throw 'Port 8001 belongs to another app. Stop that app before starting this project.' }
if (!$appHealth) {
    $appProcess = Start-Process -FilePath (Join-Path $appRoot '.venv\Scripts\python.exe') -ArgumentList @('-m','server.run_local','--port','8001','--no-browser') -WorkingDirectory $appRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $appRuntime 'server.out.log') -RedirectStandardError (Join-Path $appRuntime 'server.err.log') -PassThru
    Set-Content -LiteralPath (Join-Path $appRuntime 'server.pid') -Value $appProcess.Id -Encoding ascii
    for ($attempt = 0; $attempt -lt 25; $attempt++) {
        try { $appHealth = Invoke-RestMethod 'http://127.0.0.1:8001/api/health' -TimeoutSec 2; break } catch { Start-Sleep -Seconds 1 }
    }
}
if (!$appHealth -or $appHealth.app_variant -ne 'final-integrated' -or $appHealth.data_source -ne 'oracle') { throw 'The Oracle-backed React app is not ready.' }
if ($existingTunnel -and (Test-Path -LiteralPath $tunnelUrlFile)) {
    $appPublicUrl = (Get-Content -LiteralPath $tunnelUrlFile -Raw).Trim()
    try { $existingPublicHealth = Invoke-RestMethod -Uri ($appPublicUrl + '/api/health') -TimeoutSec 5 } catch { $existingPublicHealth = $null }
    if ($existingPublicHealth -and $existingPublicHealth.app_variant -eq 'final-integrated') {
        Write-Host $appPublicUrl
        if (!$NoBrowser) { Start-Process $appPublicUrl }
        exit
    }
    Write-Host 'The saved tunnel is disconnected. Reconnecting with HTTP2.'
    Stop-Process -Id $existingTunnel.Id
    $existingTunnel = $null
}
if (!(Test-Path -LiteralPath $tunnelExe)) { throw 'tools\cloudflared.exe is missing. See tools\cloudflared-source.json.' }
$tunnelErrorLog = Join-Path $appRuntime 'tunnel.err.log'
$tunnelProcess = Start-Process -FilePath $tunnelExe -ArgumentList @('tunnel','--protocol','http2','--url','http://127.0.0.1:8001','--no-autoupdate') -WorkingDirectory $appRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $appRuntime 'tunnel.out.log') -RedirectStandardError $tunnelErrorLog -PassThru
Set-Content -LiteralPath $tunnelPidFile -Value $tunnelProcess.Id -Encoding ascii
for ($attempt = 0; $attempt -lt 40; $attempt++) {
    Start-Sleep -Seconds 1
    $tunnelLogText = Get-Content -LiteralPath $tunnelErrorLog -Raw -ErrorAction SilentlyContinue
    if ($tunnelLogText -match 'https://[-a-z0-9]+\.trycloudflare\.com') {
        $appPublicUrl = $Matches[0]
        Set-Content -LiteralPath $tunnelUrlFile -Value $appPublicUrl -Encoding ascii
        Write-Host $appPublicUrl
        Write-Host 'Register this origin as a Kakao JavaScript SDK domain. Keep this PC on during the demonstration.'
        if (!$NoBrowser) { Start-Process $appPublicUrl }
        exit
    }
    if ($tunnelProcess.HasExited) { throw "Tunnel stopped. Check $tunnelErrorLog" }
}
throw "Public URL is not ready. Check $tunnelErrorLog"
