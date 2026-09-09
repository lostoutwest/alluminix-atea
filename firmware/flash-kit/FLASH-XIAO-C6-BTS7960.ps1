param(
  [string]$Port
)

$ErrorActionPreference = "Stop"
$kit = Split-Path -Parent $MyInvocation.MyCommand.Path
$image = Join-Path $kit "Alluminix-XIAO-C6-BTS7960.factory.bin"
$manifest = "$image.sha256"

Write-Host ""
Write-Host "ALLUMINIX XIAO ESP32-C6 / BTS7960 FLASHER" -ForegroundColor Yellow
Write-Host "Disconnect the 24 V motor supply before continuing." -ForegroundColor Red
Write-Host "USB power to the XIAO is okay."
Write-Host ""

if (-not (Test-Path $image)) { throw "Firmware image is missing: $image" }
if (-not (Test-Path $manifest)) { throw "SHA256 manifest is missing: $manifest" }

$expected = ((Get-Content $manifest -Raw).Trim() -split "\s+")[0].ToUpperInvariant()
$actual = (Get-FileHash $image -Algorithm SHA256).Hash.ToUpperInvariant()
if ($actual -ne $expected) { throw "Firmware checksum failed. Download the kit again." }
Write-Host "Firmware checksum OK." -ForegroundColor Green

$pioPython = Join-Path $env:USERPROFILE ".platformio\penv\Scripts\python.exe"
if (-not (Test-Path $pioPython)) {
  throw "PlatformIO Python was not found. Install PlatformIO in VS Code first."
}

if (-not $Port) {
  Write-Host ""
  Write-Host "Available serial ports:"
  Get-CimInstance Win32_SerialPort -ErrorAction SilentlyContinue |
    Select-Object DeviceID, Name |
    Format-Table -AutoSize
  $Port = (Read-Host "Enter the XIAO port, for example COM5").Trim()
}
if ($Port -notmatch '^COM\d+$') { throw "Invalid COM port: $Port" }

Write-Host ""
Write-Host "Checking that $Port is an ESP32-C6..."
& $pioPython -m esptool --chip esp32c6 --port $Port chip-id
if ($LASTEXITCODE -ne 0) {
  throw "Could not identify an ESP32-C6. Hold BOOT, tap RESET, release BOOT, then run this again."
}

Write-Host ""
Write-Host "Flashing the verified factory image..."
& $pioPython -m esptool --chip esp32c6 --port $Port --baud 460800 write-flash 0x0 $image
if ($LASTEXITCODE -ne 0) { throw "Flash failed. The 24 V supply must remain disconnected." }

Write-Host ""
Write-Host "FLASH COMPLETE" -ForegroundColor Green
Write-Host "Leave 24 V disconnected. Reconnect USB and check the serial monitor at 115200 first."
Read-Host "Press Enter to close"
