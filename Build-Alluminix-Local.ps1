#requires -Version 5.1
<#
Build the existing local React/Capacitor Android app and PlatformIO firmware.
Run in PowerShell from the folder containing this file:
  .\Build-Alluminix-Local.ps1 -Flash
The script asks for the app folder, firmware environment and USB COM port.
Without -Flash it only builds. -AppOnly builds only the APK.

Uses your current source and local configuration. It does not clone GitHub,
merge the standalone HTML demo, change GPIO mappings, erase the whole chip,
install an APK, or bypass firmware chip checks. It runs your project's own
build scripts, so choose the project you trust and have wired for this board.
Keep actuator/lighting power off while flashing; power the controller by USB.

Requires Node/npm, the project's Android SDK/JDK and PlatformIO for firmware.
Build dependencies may be downloaded by npm, Gradle and PlatformIO.
References:
https://capacitorjs.com/docs/android
https://developer.android.com/build/building-cmdline
https://docs.platformio.org/en/latest/core/userguide/cmd_run.html
https://docs.platformio.org/en/latest/core/userguide/device/cmd_list.html
#>
[CmdletBinding()]
param(
    [string]$ProjectPath,
    [string]$FirmwarePath,
    [string]$Environment,
    [string]$Port,
    [switch]$Flash,
    [switch]$AppOnly
)

$ErrorActionPreference = 'Stop'
$script:ApkReady = $null

function Invoke-BuildCommand {
    param([string]$Executable, [string[]]$CommandArguments)
    & $Executable @CommandArguments
    if ($LASTEXITCODE -ne 0) {
        throw "Build command failed (exit $LASTEXITCODE): $Executable"
    }
}

function Resolve-ProjectFolder {
    param([string]$Value, [string]$Prompt)
    if ([string]::IsNullOrWhiteSpace($Value)) { $Value = Read-Host $Prompt }
    $Value = $Value.Trim().Trim('"')
    if ([string]::IsNullOrWhiteSpace($Value)) { throw 'No project folder supplied.' }
    $Resolved = Resolve-Path -LiteralPath $Value
    if (-not (Test-Path -LiteralPath $Resolved.Path -PathType Container)) {
        throw 'Choose a project folder.'
    }
    return $Resolved.Path
}

function Find-PlatformIO {
    foreach ($Name in @('pio.exe', 'platformio.exe', 'pio', 'platformio')) {
        $Command = Get-Command $Name -ErrorAction SilentlyContinue
        if ($Command) { return $Command.Source }
    }
    $CoreFolder = $env:PLATFORMIO_CORE_DIR
    if (-not $CoreFolder) { $CoreFolder = Join-Path $env:USERPROFILE '.platformio' }
    $Candidate = Join-Path $CoreFolder 'penv\Scripts\platformio.exe'
    if (Test-Path -LiteralPath $Candidate) { return $Candidate }
    throw 'PlatformIO was not found. Run this from your PlatformIO terminal or install its Core first.'
}

try {
    if ($Flash -and $AppOnly) { throw 'Use -Flash or -AppOnly, not both.' }
    Write-Host "`nALLUMINIX - LOCAL BUILD" -ForegroundColor Cyan
    Write-Host 'Select your current Atea master project folder.'
    if (-not $ProjectPath -and (Test-Path -LiteralPath '.\android\gradlew.bat')) {
        $ProjectPath = (Get-Location).Path
    }
    $ProjectPath = Resolve-ProjectFolder $ProjectPath 'Local app folder (paste its full path)'
    $Wrapper = Join-Path $ProjectPath 'android\gradlew.bat'
    $PackageFile = Join-Path $ProjectPath 'package.json'
    if (-not (Test-Path -LiteralPath $Wrapper) -or -not (Test-Path -LiteralPath $PackageFile)) {
        throw 'This folder is not the React/Capacitor Android project. Choose the folder containing package.json and android\gradlew.bat.'
    }
    $Package = Get-Content -LiteralPath $PackageFile -Raw | ConvertFrom-Json
    if (-not $Package.scripts.build) { throw 'The local package.json has no build script.' }
    $CapacitorConfig = @('capacitor.config.ts', 'capacitor.config.json', 'capacitor.config.js') |
        Where-Object { Test-Path -LiteralPath (Join-Path $ProjectPath $_) }
    if (-not $CapacitorConfig) { throw 'No Capacitor configuration was found in this folder.' }

    $Npm = Get-Command 'npm.cmd' -ErrorAction SilentlyContinue
    if (-not $Npm) { throw 'Node/npm was not found. Open a terminal where your local app normally builds.' }
    if (-not $env:JAVA_HOME) {
        $StudioJdk = Join-Path $env:ProgramFiles 'Android\Android Studio\jbr'
        if (Test-Path -LiteralPath (Join-Path $StudioJdk 'bin\javac.exe')) {
            $env:JAVA_HOME = $StudioJdk
        }
    }
    if ($env:JAVA_HOME) {
        $Compiler = Join-Path $env:JAVA_HOME 'bin\javac.exe'
        if (-not (Test-Path -LiteralPath $Compiler)) { throw 'JAVA_HOME does not point to a full JDK.' }
    } else {
        $Javac = Get-Command 'javac.exe' -ErrorAction SilentlyContinue
        if (-not $Javac) { throw 'No JDK compiler found. Use the JDK configured for your local Android project.' }
    }
    if (-not $env:ANDROID_HOME -and -not $env:ANDROID_SDK_ROOT) {
        $Sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
        if (Test-Path -LiteralPath $Sdk) { $env:ANDROID_HOME = $Sdk }
    }

    # Resolve firmware before the APK build, but never choose a board from a guess.
    if (-not $AppOnly) {
        $Pio = Find-PlatformIO
        if (-not $FirmwarePath) {
            $Candidates = @($ProjectPath, (Join-Path $ProjectPath 'firmware')) |
                Where-Object { Test-Path -LiteralPath (Join-Path $_ 'platformio.ini') }
            if (@($Candidates).Count -eq 1) { $FirmwarePath = @($Candidates)[0] }
        }
        $FirmwarePath = Resolve-ProjectFolder $FirmwarePath 'Local firmware folder (containing platformio.ini)'
        $IniFile = Join-Path $FirmwarePath 'platformio.ini'
        if (-not (Test-Path -LiteralPath $IniFile)) { throw 'No platformio.ini found in the firmware folder.' }
        $IniText = Get-Content -LiteralPath $IniFile -Raw
        $EnvNames = @([regex]::Matches($IniText, '(?m)^\s*\[env:([^\]\r\n]+)\]') |
            ForEach-Object { $_.Groups[1].Value.Trim() } | Select-Object -Unique)
        if ($EnvNames.Count -eq 0) { throw 'No PlatformIO environments found. Open this firmware in PlatformIO to choose its configuration.' }
        Write-Host "`nFirmware environments in your local project:"
        $EnvNames | ForEach-Object { Write-Host "  $_" }
        if (-not $Environment) {
            $Environment = Read-Host 'Exact environment for the connected board and its current wiring'
        }
        $Environment = $Environment.Trim()
        if ($Environment -notin $EnvNames) { throw 'That environment is not declared in this local platformio.ini.' }
        Write-Host "Firmware: $FirmwarePath"
        Write-Host "Environment: $Environment"
    }

    Write-Host "`nBuilding Android from $ProjectPath" -ForegroundColor Cyan
    Push-Location -LiteralPath $ProjectPath
    try {
        $Cap = Join-Path $ProjectPath 'node_modules\.bin\cap.cmd'
        if (-not (Test-Path -LiteralPath $Cap)) {
            if (-not (Test-Path -LiteralPath (Join-Path $ProjectPath 'package-lock.json'))) {
                throw 'Dependencies are missing and there is no package-lock.json. Install the project dependencies using its normal package manager, then rerun.'
            }
            Invoke-BuildCommand $Npm.Source @('ci')
        }
        if (-not (Test-Path -LiteralPath $Cap)) { throw 'The local Capacitor CLI is missing after dependency installation.' }
        Invoke-BuildCommand $Npm.Source @('run', 'build')
        Invoke-BuildCommand $Cap @('sync', 'android')
        Push-Location -LiteralPath (Join-Path $ProjectPath 'android')
        try {
            Invoke-BuildCommand $Wrapper @('--no-daemon', '--console=plain', 'assembleDebug')
        } finally { Pop-Location }
    } finally { Pop-Location }

    $ApkSource = Join-Path $ProjectPath 'android\app\build\outputs\apk\debug\app-debug.apk'
    if (-not (Test-Path -LiteralPath $ApkSource)) {
        throw 'Gradle completed, but the standard debug APK path was not found. Check android\app\build\outputs\apk for your local build variants.'
    }
    $OutputFolder = Join-Path $env:LOCALAPPDATA ('Alluminix\Builds\' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
    New-Item -ItemType Directory -Path $OutputFolder -Force | Out-Null
    $script:ApkReady = Join-Path $OutputFolder 'Alluminix-local-debug.apk'
    Copy-Item -LiteralPath $ApkSource -Destination $script:ApkReady
    Write-Host "`nAPK READY: $script:ApkReady" -ForegroundColor Green

    $FlashCompleted = $false
    if (-not $AppOnly) {
        Write-Host "`nBuilding the selected local firmware" -ForegroundColor Cyan
        # Explicit build target prevents a local default upload target from flashing here.
        Invoke-BuildCommand $Pio @('run', '--project-dir', $FirmwarePath, '--environment', $Environment, '--target', 'buildprog')
        if ($Flash) {
            Write-Host "`nUSB FLASH: keep 24V actuator/lighting power OFF; use USB controller power." -ForegroundColor Yellow
            Write-Host 'Close Serial Monitor before continuing. Select the controller port below.'
            $DeviceJson = & $Pio device list --json-output
            if ($LASTEXITCODE -ne 0) { throw 'PlatformIO could not list serial devices.' }
            $Devices = @(($DeviceJson -join "`n") | ConvertFrom-Json)
            if ($Devices.Count -eq 0) { throw 'No serial device found. Connect the controller with a data USB cable.' }
            foreach ($Device in $Devices) { Write-Host ("  {0}  {1}" -f $Device.port, $Device.description) }
            if (-not $Port) { $Port = Read-Host 'Controller COM port to flash' }
            $Port = $Port.Trim()
            if ($Port -notmatch '^COM[0-9]+$' -or $Port -notin @($Devices | ForEach-Object { $_.port })) {
                throw 'Choose a COM port shown in the device list.'
            }
            Invoke-BuildCommand $Pio @('run', '--project-dir', $FirmwarePath, '--environment', $Environment, '--target', 'upload', '--upload-port', $Port)
            $FlashCompleted = $true
            Write-Host 'PlatformIO reported upload success. On-device roof/lighting checks still remain.' -ForegroundColor Green
        }
    }

    [ordered]@{
        appSource = $ProjectPath
        apk = $script:ApkReady
        apkSha256 = (Get-FileHash -LiteralPath $script:ApkReady -Algorithm SHA256).Hash
        firmwareSource = $FirmwarePath
        firmwareEnvironment = $Environment
        usbPort = $Port
        firmwareUploadSucceeded = $FlashCompleted
        hardwareFunctionVerified = $false
        created = (Get-Date).ToString('o')
    } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $OutputFolder 'build-result.json') -Encoding UTF8
    Write-Host "`nOutput folder: $OutputFolder"
    exit 0
} catch {
    Write-Host "`nSTOPPED: $($_.Exception.Message)" -ForegroundColor Red
    if ($script:ApkReady) { Write-Host "Your completed APK is still at: $script:ApkReady" }
    Write-Host 'Send the error text back here. No successful build or flash is claimed for a failed step.'
    exit 1
}
