param([switch]$Stop, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$projectPath = $PSScriptRoot
$runtimePath = Join-Path $projectPath '.runtime'
New-Item -ItemType Directory -Path $runtimePath -Force | Out-Null
$tunnelExe = Join-Path $projectPath 'tools\cloudflared.exe'
$pidFile = Join-Path $runtimePath 'tunnel.pid'
$urlFile = Join-Path $runtimePath 'public-url.txt'
$existingTunnel = $null
if (Test-Path -LiteralPath $pidFile) {
    $tunnelId = [int](Get-Content -LiteralPath $pidFile -Raw)
    $existingTunnel = Get-Process -Id $tunnelId -ErrorAction SilentlyContinue
    # Windows may reuse a saved PID after reboot. Never act on an unrelated process.
    if ($existingTunnel -and $existingTunnel.Path -ne $tunnelExe) { $existingTunnel = $null }
}
if ($Stop) {
    if ($existingTunnel) { Stop-Process -Id $existingTunnel.Id }
    Write-Host 'Public tunnel stopped. Local app and database remain available.'
    exit
}
if ($existingTunnel -and (Test-Path -LiteralPath $urlFile)) {
    $publicUrl = (Get-Content -LiteralPath $urlFile -Raw).Trim()
    Write-Host $publicUrl
    if (!$NoBrowser) { Start-Process $publicUrl }
    exit
}
if (!(Test-Path -LiteralPath $tunnelExe)) { throw 'tools\cloudflared.exe is missing. See tools\cloudflared-source.json.' }
try { $health = Invoke-RestMethod 'http://127.0.0.1:8001/api/health' -TimeoutSec 2 } catch { $health = $null }
if (!$health) {
    Start-Process -FilePath (Join-Path $projectPath '.venv\Scripts\python.exe') -ArgumentList '-m server.run_local --port 8001 --no-browser' -WorkingDirectory $projectPath -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtimePath 'server.out.log') -RedirectStandardError (Join-Path $runtimePath 'server.err.log') | Out-Null
    for ($attempt=0; $attempt -lt 30; $attempt++) {
        try { $health = Invoke-RestMethod 'http://127.0.0.1:8001/api/health' -TimeoutSec 2; break } catch { Start-Sleep -Seconds 1 }
    }
}
if (!$health -or $health.data_source -ne 'oracle') { throw 'Oracle app on port 8001 is not ready.' }
$tunnelLog = Join-Path $runtimePath 'tunnel.err.log'
$tunnel = Start-Process -FilePath $tunnelExe -ArgumentList 'tunnel --url http://127.0.0.1:8001 --no-autoupdate' -WorkingDirectory $projectPath -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtimePath 'tunnel.out.log') -RedirectStandardError $tunnelLog -PassThru
Set-Content -LiteralPath $pidFile -Value $tunnel.Id -Encoding ascii
for ($attempt=0; $attempt -lt 40; $attempt++) {
    Start-Sleep -Seconds 1
    $logText = Get-Content -LiteralPath $tunnelLog -Raw -ErrorAction SilentlyContinue
    if ($logText -match 'https://[-a-z0-9]+\.trycloudflare\.com') {
        $publicUrl = $Matches[0]
        Set-Content -LiteralPath $urlFile -Value $publicUrl -Encoding ascii
        Write-Host $publicUrl
        Write-Host 'Share this HTTPS URL. Keep this PC on. Restarting the tunnel creates a new URL.'
        if (!$NoBrowser) { Start-Process $publicUrl }
        exit
    }
    if ($tunnel.HasExited) { throw "Tunnel stopped. Check $tunnelLog" }
}
throw "No public URL yet. Check $tunnelLog"
