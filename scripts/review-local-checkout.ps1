[CmdletBinding()]
param([string]$ProjectPath = "$env:USERPROFILE\Documents\Projects\Atea Automation Master")
$ErrorActionPreference = 'Stop'
$ProjectPath = (Resolve-Path -LiteralPath $ProjectPath).Path
Write-Host 'ATEA local checkout review: no pull, reset, clean, checkout or upload will run.'
& git -C $ProjectPath rev-parse --show-toplevel
if ($LASTEXITCODE -ne 0) { throw 'This folder is not a Git checkout.' }
Write-Host 'Local branch:'
& git -C $ProjectPath branch --show-current
Write-Host 'Local HEAD:'
& git -C $ProjectPath log -1 --format='%H %cI %s'
Write-Host 'Last fetched origin/main (may be stale):'
& git -C $ProjectPath rev-parse --verify refs/remotes/origin/main
Write-Host 'Tracked changes and untracked paths (no file contents):'
& git -C $ProjectPath status --short --untracked-files=all
Write-Host 'Selected current-source SHA-256 fingerprints:'
foreach ($relative in @('firmware\src\main.ino','firmware\include\atea_network.h','firmware\include\atea_ota.h','src\app\App.jsx','src\features\device\bleProvisioningService.ts','src\features\device\mqttDeviceService.ts','vite.config.ts','package.json','package-lock.json')) {
    $path = Join-Path $ProjectPath $relative
    if (Test-Path -LiteralPath $path) {
        $hash = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
        Write-Host "$relative $hash"
    }
}
Write-Host 'Private environment/device settings were not read or displayed. Source drift may require review before promoting the release branch.'
