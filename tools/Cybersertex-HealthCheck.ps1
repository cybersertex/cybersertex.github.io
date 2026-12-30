#requires -Version 5.1
<#
.SYNOPSIS
    Cybersertex PC Health Check - read-only Windows diagnostic.

.DESCRIPTION
    Collects hardware, storage, battery, security and reliability signals, then
    writes a CSV file and a readable HTML report. No settings are changed and no
    administrator rights are required. Some checks may show UNAVAILABLE without
    elevation.

.PARAMETER OutputPath
    Folder for the reports. Defaults to the Desktop (or Documents).

.PARAMETER OpenReport
    Open the HTML report when the scan finishes.

.PARAMETER SkipNetwork
    Skip the internet reachability test.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\Cybersertex-HealthCheck.ps1

.EXAMPLE
    .\Cybersertex-HealthCheck.ps1 -OutputPath C:\Temp\reports -OpenReport
#>

[CmdletBinding()]
param(
    [string]$OutputPath,
    [switch]$OpenReport,
    [switch]$SkipNetwork
)

$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$scanTime = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
$reportBase = "Cybersertex-Health-$stamp"

if (-not $OutputPath -or -not $OutputPath.Trim()) {
    $OutputPath = [Environment]::GetFolderPath('Desktop')
    if (-not $OutputPath) { $OutputPath = [Environment]::GetFolderPath('MyDocuments') }
    if (-not $OutputPath) { $OutputPath = (Get-Location).Path }
}

try {
    if (-not (Test-Path -LiteralPath $OutputPath)) {
        New-Item -ItemType Directory -Path $OutputPath -Force | Out-Null
    }
    $probe = Join-Path $OutputPath '.cybersertex-write-test'
    Set-Content -LiteralPath $probe -Value 'ok' -Encoding ASCII
    Remove-Item -LiteralPath $probe -Force
} catch {
    Write-Host "Could not write to $OutputPath. Falling back to the current folder." -ForegroundColor Yellow
    $OutputPath = (Get-Location).Path
}

$csvPath = Join-Path $OutputPath "$reportBase.csv"
$htmlPath = Join-Path $OutputPath "$reportBase.html"

$results = New-Object System.Collections.Generic.List[object]

function Add-Result {
    param(
        [string]$Category,
        [string]$Check,
        [string]$Result,
        [string]$Detail,
        [string]$Notes = ''
    )

    $results.Add([pscustomobject]@{
        Category = $Category
        Check    = $Check
        Result   = $Result
        Detail   = $Detail
        Notes    = $Notes
    })
}

function ConvertTo-HtmlSafe {
    param([string]$Text)
    if ($null -eq $Text) { return '' }
    return [System.Security.SecurityElement]::Escape([string]$Text)
}

# ------------------------------------------------------------------
# System and memory
# ------------------------------------------------------------------

$os = Get-CimInstance -ClassName Win32_OperatingSystem
$cs = Get-CimInstance -ClassName Win32_ComputerSystem
$cpu = Get-CimInstance -ClassName Win32_Processor | Select-Object -First 1

if ($os) {
    Add-Result 'System' 'Operating system' 'INFO' "$($os.Caption) - build $($os.BuildNumber)" "$($os.Version)"
}

if ($cs) {
    Add-Result 'System' 'Device' 'INFO' "$($cs.Manufacturer) $($cs.Model)".Trim() $env:COMPUTERNAME
}

if ($cpu) {
    $cpuValue = "$($cpu.NumberOfCores) cores / $($cpu.NumberOfLogicalProcessors) threads"
    $clock = [math]::Round($cpu.MaxClockSpeed / 1000, 2)
    Add-Result 'System' 'Processor' 'INFO' "$($cpu.Name) - $cpuValue" "$clock GHz max"
}

if ($cs -and $cs.TotalPhysicalMemory -gt 0) {
    $totalGb = [math]::Round($cs.TotalPhysicalMemory / 1GB, 1)
    $freeKb = 0
    if ($os) { $freeKb = [double]$os.FreePhysicalMemory }
    $freeGb = [math]::Round($freeKb / 1MB, 1)
    $usedPct = [math]::Round((1 - (($freeKb * 1KB) / $cs.TotalPhysicalMemory)) * 100)

    if ($totalGb -ge 8) { $ramResult = 'PASS' }
    elseif ($totalGb -ge 4) { $ramResult = 'WARN' }
    else { $ramResult = 'FAIL' }

    Add-Result 'Memory' 'Installed RAM' $ramResult "$totalGb GB installed - $freeGb GB free right now" 'Check Task Manager if apps feel slow.'

    if ($usedPct -ge 90) {
        Add-Result 'Memory' 'Memory pressure' 'FAIL' "$usedPct% of physical memory is in use." 'Close heavy apps and check for leaks.'
    } elseif ($usedPct -ge 80) {
        Add-Result 'Memory' 'Memory pressure' 'WARN' "$usedPct% of physical memory is in use." 'Close unused apps before heavy work.'
    } else {
        Add-Result 'Memory' 'Memory pressure' 'PASS' "$usedPct% of physical memory is in use." 'No action needed.'
    }
}

$cpuLoad = (Get-CimInstance -ClassName Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
if ($null -ne $cpuLoad) {
    $loadRounded = [math]::Round($cpuLoad)
    if ($loadRounded -ge 85) {
        Add-Result 'Performance' 'CPU load' 'WARN' "$loadRounded% average load at scan time." 'Check Task Manager for the process using the CPU.'
    } else {
        Add-Result 'Performance' 'CPU load' 'PASS' "$loadRounded% average load at scan time." 'No action needed.'
    }
}

if ($os -and $os.LastBootUpTime) {
    $uptime = (Get-Date) - $os.LastBootUpTime
    $uptimeText = '{0} days {1} hours' -f $uptime.Days, $uptime.Hours
    if ($uptime.TotalDays -ge 30) {
        Add-Result 'Performance' 'Uptime' 'WARN' "The system has been running for $uptimeText." 'Restart to clear pending updates and leaked memory.'
    } else {
        Add-Result 'Performance' 'Uptime' 'PASS' "The system has been running for $uptimeText." 'No action needed.'
    }
}

# Pending reboot
$pendingReboot = $false
$pendingKeys = @(
    'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending',
    'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\PackagesPending',
    'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired'
)
foreach ($key in $pendingKeys) {
    if (Test-Path -LiteralPath $key) { $pendingReboot = $true }
}
$sessionManager = Get-ItemProperty -LiteralPath 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager' -Name PendingFileRenameOperations
if ($sessionManager -and $sessionManager.PendingFileRenameOperations) { $pendingReboot = $true }

if ($pendingReboot) {
    Add-Result 'Updates' 'Pending reboot' 'WARN' 'Windows has updates or file changes waiting for a restart.' 'Restart when it is convenient to finish installing them.'
} else {
    Add-Result 'Updates' 'Pending reboot' 'PASS' 'No pending reboot was detected.' 'No action needed.'
}

$hotfix = Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 1
if ($hotfix -and $hotfix.InstalledOn) {
    $updateAge = [math]::Round(((Get-Date) - $hotfix.InstalledOn).TotalDays)
    $hotfixId = $hotfix.HotFixID
    if ($updateAge -gt 60) {
        Add-Result 'Updates' 'Recent update' 'WARN' "The latest installed update is $hotfixId from $($hotfix.InstalledOn.ToString('yyyy-MM-dd'))." 'Check Windows Update for newer cumulative updates.'
    } else {
        Add-Result 'Updates' 'Recent update' 'PASS' "Latest installed update: $hotfixId ($($hotfix.InstalledOn.ToString('yyyy-MM-dd')))." 'No action needed.'
    }
} else {
    Add-Result 'Updates' 'Recent update' 'INFO' 'Installed update history is not available through Win32_QuickFixEngineering.' 'Check Windows Update in Settings.'
}

# ------------------------------------------------------------------
# Storage and SMART
# ------------------------------------------------------------------

$physicalDisks = Get-PhysicalDisk
if ($physicalDisks) {
    foreach ($disk in $physicalDisks) {
        $sizeGb = if ($disk.Size) { [math]::Round($disk.Size / 1GB, 0) } else { 0 }
        $health = [string]$disk.HealthStatus
        $media = [string]$disk.MediaType

        if ($health -eq 'Healthy') {
            $diskResult = 'PASS'
            $diskNote = 'No action needed.'
        } else {
            $diskResult = 'FAIL'
            $diskNote = 'Back up important data and run the drive vendor diagnostic.'
        }

        Add-Result 'Storage' "Disk: $($disk.FriendlyName)" $diskResult "$sizeGb GB - $media - $health" $diskNote
    }
} else {
    Add-Result 'Storage' 'Physical disks' 'UNAVAILABLE' 'Physical disk details are not available on this system.' 'Run as administrator or use the drive vendor tool.'
}

$smart = Get-CimInstance -Namespace 'root\wmi' -ClassName MSStorageDriver_FailurePredictStatus
if ($smart) {
    foreach ($entry in @($smart)) {
        if ($entry.PredictFailure) {
            Add-Result 'Storage' 'SMART failure prediction' 'FAIL' 'SMART predicts an imminent drive failure.' 'Back up important data now and replace the drive.'
        } else {
            Add-Result 'Storage' 'SMART failure prediction' 'PASS' 'SMART does not predict a failure on this drive.' 'Keep backups current.'
        }
    }
} else {
    Add-Result 'Storage' 'SMART failure prediction' 'UNAVAILABLE' 'SMART failure prediction is not exposed by Windows on this system.' 'Use the drive vendor tool for a full SMART report.'
}

$reliability = Get-StorageReliabilityCounter
if ($reliability) {
    foreach ($counter in @($reliability)) {
        $label = if ($counter.DeviceId) { "Reliability: $($counter.DeviceId)" } else { 'Reliability counters' }

        if ($null -ne $counter.Temperature) {
            $temp = [math]::Round($counter.Temperature)
            if ($temp -ge 60) {
                Add-Result 'Storage' $label 'WARN' "Drive temperature is $temp C." 'Improve airflow around the drive and check the cooling.'
            } else {
                Add-Result 'Storage' $label 'PASS' "Drive temperature is $temp C." 'No action needed.'
            }
        }

        if ($null -ne $counter.Wear) {
            $wear = [math]::Round($counter.Wear)
            if ($wear -ge 80) {
                Add-Result 'Storage' 'SSD wear' 'WARN' "The SSD has used approximately $wear% of its rated write endurance." 'Back up now and plan a replacement.'
            } else {
                Add-Result 'Storage' 'SSD wear' 'PASS' "Estimated SSD wear is $wear%." 'No action needed.'
            }
        }

        if (($counter.ReadErrorsTotal -as [int]) -gt 0 -or ($counter.WriteErrorsTotal -as [int]) -gt 0) {
            Add-Result 'Storage' 'Drive I/O errors' 'WARN' 'The drive reports read or write errors.' 'Back up important data and run the manufacturer diagnostic.'
        }
    }
}

$volumes = Get-CimInstance -ClassName Win32_LogicalDisk -Filter 'DriveType=3'
foreach ($volume in @($volumes)) {
    if (-not $volume -or -not $volume.Size) { continue }

    $freeGb = [math]::Round($volume.FreeSpace / 1GB, 1)
    $sizeGb = [math]::Round($volume.Size / 1GB, 1)
    $freePct = [math]::Round(($volume.FreeSpace / $volume.Size) * 100)

    if ($freePct -le 5) {
        $volumeResult = 'FAIL'
        $volumeNote = 'Free space urgently. Move or delete large files and empty the recycle bin.'
    } elseif ($freePct -le 15) {
        $volumeResult = 'WARN'
        $volumeNote = 'Free space is low. Clear temp files and move large files to another drive.'
    } else {
        $volumeResult = 'PASS'
        $volumeNote = 'No action needed.'
    }

    Add-Result 'Storage' "Volume $($volume.DeviceID)" $volumeResult "$freeGb GB free of $sizeGb GB" $volumeNote
}

# ------------------------------------------------------------------
# Graphics, battery and thermals
# ------------------------------------------------------------------

$gpus = Get-CimInstance -ClassName Win32_VideoController
foreach ($gpu in @($gpus)) {
    if (-not $gpu) { continue }

    $driverDate = if ($gpu.DriverDate) { $gpu.DriverDate.ToString('yyyy-MM-dd') } else { 'unknown' }
    $driverAge = if ($gpu.DriverDate) { [math]::Round(((Get-Date) - $gpu.DriverDate).TotalDays) } else { $null }
    $adapterRam = if ($gpu.AdapterRAM -and $gpu.AdapterRAM -gt 0) { "$([math]::Round($gpu.AdapterRAM / 1GB, 1)) GB" } else { 'shared / unknown' }

    if ($null -ne $driverAge -and $driverAge -gt 730) {
        Add-Result 'Graphics' "GPU: $($gpu.Name)" 'WARN' "Driver $($gpu.DriverVersion) is dated $driverDate." 'Install the latest graphics driver from the GPU vendor.'
    } else {
        Add-Result 'Graphics' "GPU: $($gpu.Name)" 'PASS' "Driver $($gpu.DriverVersion) - $driverDate - $adapterRam" 'No action needed.'
    }
}

$battery = Get-CimInstance -ClassName Win32_Battery
if (-not $battery) {
    Add-Result 'Battery' 'Battery' 'INFO' 'No battery detected. This is normal on a desktop.' ''
} else {
    foreach ($batteryItem in @($battery)) {
        $charge = $batteryItem.EstimatedChargeRemaining
        $onAc = ($batteryItem.BatteryStatus -eq 2)
        $batteryLabel = if ($batteryItem.Name) { [string]$batteryItem.Name } else { 'Battery' }

        if ($onAc) {
            Add-Result 'Battery' $batteryLabel 'PASS' "Charge $charge% - connected to power." 'No action needed.'
        } elseif ($charge -ge 50) {
            Add-Result 'Battery' $batteryLabel 'PASS' "Charge $charge% - running on battery." 'No action needed.'
        } elseif ($charge -ge 20) {
            Add-Result 'Battery' $batteryLabel 'WARN' "Charge $charge% - running on battery." 'Keep the charger connected during heavy work.'
        } else {
            Add-Result 'Battery' $batteryLabel 'FAIL' "Charge $charge% - running on battery." 'Connect the charger now.'
        }
    }
}

$thermal = Get-CimInstance -Namespace 'root\wmi' -ClassName MSAcpi_ThermalZoneTemperature
$thermalReported = $false
if ($thermal) {
    foreach ($zone in @($thermal)) {
        if (-not $zone.CurrentTemperature) { continue }
        $celsius = [math]::Round(($zone.CurrentTemperature / 10) - 273.15, 1)
        if ($celsius -lt -20 -or $celsius -gt 150) { continue }
        $thermalReported = $true

        if ($celsius -ge 85) {
            Add-Result 'Thermals' 'Thermal zone' 'WARN' "A thermal zone reports $celsius C." 'Check fan operation, vents and thermal paste.'
        } else {
            Add-Result 'Thermals' 'Thermal zone' 'PASS' "A thermal zone reports $celsius C." 'No action needed.'
        }
    }
}
if (-not $thermalReported) {
    Add-Result 'Thermals' 'Temperature sensor' 'UNAVAILABLE' 'Windows did not expose a usable thermal zone (common on desktops and many laptops).' 'Use the manufacturer tool for temperatures.'
}

# ------------------------------------------------------------------
# Security and reliability
# ------------------------------------------------------------------

if (Get-Command Get-MpComputerStatus -ErrorAction SilentlyContinue) {
    $defender = Get-MpComputerStatus
    if ($defender) {
        if ($defender.RealTimeProtectionEnabled) {
            Add-Result 'Security' 'Defender real-time protection' 'PASS' 'Real-time protection is on.' 'No action needed.'
        } else {
            Add-Result 'Security' 'Defender real-time protection' 'WARN' 'Real-time protection is off.' 'Turn it back on unless another antivirus is managing protection.'
        }

        if ($null -ne $defender.AntivirusSignatureAge) {
            $sigAge = [int]$defender.AntivirusSignatureAge
            if ($sigAge -gt 7) {
                Add-Result 'Security' 'Defender signatures' 'WARN' "Signatures are $sigAge days old." 'Run Windows Update or update Defender definitions.'
            } else {
                Add-Result 'Security' 'Defender signatures' 'PASS' "Signatures are $sigAge days old." 'No action needed.'
            }
        }
    }
} else {
    Add-Result 'Security' 'Microsoft Defender' 'UNAVAILABLE' 'Defender status is not available.' 'Check Windows Security manually.'
}

if (Get-Command Get-NetFirewallProfile -ErrorAction SilentlyContinue) {
    $profiles = Get-NetFirewallProfile
    $disabledProfiles = @($profiles | Where-Object { -not $_.Enabled } | ForEach-Object { $_.Name })
    if ($disabledProfiles.Count -gt 0) {
        Add-Result 'Security' 'Windows Firewall' 'WARN' "Firewall is off for: $($disabledProfiles -join ', ')." 'Turn on the firewall for every network profile.'
    } else {
        Add-Result 'Security' 'Windows Firewall' 'PASS' 'The firewall is enabled for all profiles.' 'No action needed.'
    }
} else {
    Add-Result 'Security' 'Windows Firewall' 'UNAVAILABLE' 'Firewall status is not available.' 'Check Windows Security manually.'
}

$since = (Get-Date).AddDays(-7)
$systemErrors = Get-WinEvent -FilterHashtable @{ LogName = 'System'; Level = 1, 2; StartTime = $since } -MaxEvents 40
if ($systemErrors) {
    $errorCount = @($systemErrors).Count
    $latest = @($systemErrors)[0]
    $latestText = $latest.Message -replace '\s+', ' '
    if ($latestText.Length -gt 150) { $latestText = $latestText.Substring(0, 150) + '...' }

    if ($errorCount -ge 10) {
        Add-Result 'Reliability' 'Recent system errors' 'WARN' "$errorCount critical/error events in the last 7 days. Latest: $latestText" 'Review Event Viewer and update the affected driver or app.'
    } else {
        Add-Result 'Reliability' 'Recent system errors' 'INFO' "$errorCount critical/error events in the last 7 days. Latest: $latestText" 'A few errors can be normal. Watch for repeated patterns.'
    }
} else {
    Add-Result 'Reliability' 'Recent system errors' 'PASS' 'No critical or error events in the System log for the last 7 days.' 'No action needed.'
}

$shutdownEvents = Get-WinEvent -FilterHashtable @{ LogName = 'System'; Id = 41, 6008; StartTime = $since } -MaxEvents 10
if ($shutdownEvents) {
    $shutdownCount = @($shutdownEvents).Count
    Add-Result 'Reliability' 'Unexpected shutdowns' 'WARN' "$shutdownCount unexpected shutdown or power-loss event(s) in the last 7 days." 'Check the power supply, battery and cooling. Back up important data.'
} else {
    Add-Result 'Reliability' 'Unexpected shutdowns' 'PASS' 'No unexpected shutdown events in the last 7 days.' 'No action needed.'
}

$startup = Get-CimInstance -ClassName Win32_StartupCommand
if ($startup) {
    $startupCount = @($startup).Count
    if ($startupCount -gt 20) {
        Add-Result 'Performance' 'Startup items' 'WARN' "$startupCount startup entries are registered." 'Disable apps you do not need at login in Task Manager.'
    } else {
        Add-Result 'Performance' 'Startup items' 'INFO' "$startupCount startup entries are registered." 'Review them if boot time is slow.'
    }
}

$adapters = Get-NetAdapter | Where-Object { $_.Status -eq 'Up' }
if ($adapters) {
    $adapterNames = @($adapters | ForEach-Object { "$($_.Name) ($($_.LinkSpeed))" }) -join ', '
    Add-Result 'Network' 'Active adapter' 'PASS' $adapterNames 'No action needed.'
} else {
    Add-Result 'Network' 'Active adapter' 'WARN' 'No active network adapter was detected.' 'Check Wi-Fi, Ethernet and adapter drivers.'
}

if (-not $SkipNetwork) {
    $online = Test-Connection -ComputerName '1.1.1.1' -Count 1 -Quiet
    if ($online) {
        Add-Result 'Network' 'Internet reachability' 'PASS' 'A test connection to 1.1.1.1 succeeded.' 'No action needed.'
    } else {
        Add-Result 'Network' 'Internet reachability' 'WARN' 'A test connection to 1.1.1.1 failed.' 'Check the router, DNS and firewall rules.'
    }
}

# ------------------------------------------------------------------
# Score
# ------------------------------------------------------------------

$scored = @($results | Where-Object { $_.Result -in @('PASS', 'WARN', 'FAIL') })
$score = $null
if ($scored.Count -gt 0) {
    $points = 0.0
    foreach ($item in $scored) {
        switch ($item.Result) {
            'PASS' { $points += 100 }
            'WARN' { $points += 55 }
            'FAIL' { $points += 20 }
        }
    }
    $score = [math]::Round($points / $scored.Count)
}

if ($null -eq $score) {
    $verdict = 'Incomplete'
} elseif ($score -ge 85) {
    $verdict = 'Excellent condition'
} elseif ($score -ge 70) {
    $verdict = 'Running well'
} elseif ($score -ge 50) {
    $verdict = 'Needs attention'
} else {
    $verdict = 'At risk'
}

$scoreText = if ($null -ne $score) { [string]$score } else { '--' }
$scorePercent = if ($null -ne $score) { [int]$score } else { 0 }
$deviceTitle = if ($cs) { "$($cs.Manufacturer) $($cs.Model)".Trim() } else { $env:COMPUTERNAME }
$reportTitle = if ($env:COMPUTERNAME) { "$env:COMPUTERNAME health report" } else { 'PC health report' }

$reportTitleHtml = ConvertTo-HtmlSafe $reportTitle
$deviceTitleHtml = ConvertTo-HtmlSafe $deviceTitle
$computerHtml = ConvertTo-HtmlSafe $env:COMPUTERNAME
$scanTimeHtml = ConvertTo-HtmlSafe $scanTime
$verdictHtml = ConvertTo-HtmlSafe $verdict

# ------------------------------------------------------------------
# CSV report
# ------------------------------------------------------------------

$csvRows = foreach ($item in $results) {
    [pscustomobject]@{
        'Scan Time' = $scanTime
        'Computer'  = $env:COMPUTERNAME
        'Score'     = if ($null -ne $score) { $score } else { 'Incomplete' }
        'Verdict'   = $verdict
        'Category'  = $item.Category
        'Check'     = $item.Check
        'Result'    = $item.Result
        'Detail'    = $item.Detail
        'Notes'     = $item.Notes
    }
}

$csvRows | Export-Csv -LiteralPath $csvPath -NoTypeInformation -Encoding UTF8

# ------------------------------------------------------------------
# HTML report
# ------------------------------------------------------------------

$rowsHtml = New-Object System.Text.StringBuilder
foreach ($item in $results) {
    $rowClass = switch ($item.Result) {
        'PASS' { 'pass' }
        'WARN' { 'warn' }
        'FAIL' { 'fail' }
        default { 'info' }
    }
    $category = ConvertTo-HtmlSafe $item.Category
    $check = ConvertTo-HtmlSafe $item.Check
    $detail = ConvertTo-HtmlSafe $item.Detail
    $notes = ConvertTo-HtmlSafe $item.Notes

    [void]$rowsHtml.AppendLine(('<tr class="{0}"><td>{1}</td><td><strong>{2}</strong><br><span>{3}</span></td><td><span class="tag {0}">{4}</span></td><td>{5}</td></tr>' -f $rowClass, $category, $check, $detail, $item.Result, $notes))
}

$html = @"
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cybersertex PC health report - $scanTimeHtml</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 40px 20px; background: #05080e; color: #f2f7ff; font-family: "Segoe UI", Arial, sans-serif; line-height: 1.6; }
  .wrap { max-width: 980px; margin: 0 auto; }
  .brand { color: #b9e1ff; font: 600 11px/1.4 Consolas, monospace; letter-spacing: .16em; text-transform: uppercase; }
  h1 { margin: 10px 0 6px; font-size: clamp(30px, 5vw, 44px); letter-spacing: -.04em; }
  .meta { margin: 0; color: #94a4b8; font-size: 13px; }
  .score { display: flex; align-items: center; gap: 22px; margin: 26px 0 24px; padding: 24px; border: 1px solid rgba(224,238,255,.14); border-radius: 20px; background: linear-gradient(145deg, #0e151f, #080d14); }
  .dial { display: grid; width: 110px; height: 110px; flex: none; place-items: center; border-radius: 50%; background: conic-gradient(#b9e1ff $scorePercent%, rgba(255,255,255,.08) 0); }
  .dial span { display: grid; width: 84px; height: 84px; place-items: center; border-radius: 50%; background: #090f17; font-size: 30px; font-weight: 600; letter-spacing: -.04em; }
  .score h2 { margin: 0 0 5px; font-size: 24px; letter-spacing: -.03em; }
  .score p { margin: 0; color: #94a4b8; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; border: 1px solid rgba(224,238,255,.12); border-radius: 16px; overflow: hidden; background: #0a1018; }
  thead th { padding: 12px 14px; background: #101823; color: #b9c6d8; font-size: 11px; letter-spacing: .08em; text-align: left; text-transform: uppercase; }
  tbody td { padding: 12px 14px; border-top: 1px solid rgba(224,238,255,.08); font-size: 13px; vertical-align: top; }
  tbody td:first-child { color: #94a4b8; white-space: nowrap; }
  tbody td strong { font-size: 13px; }
  tbody td span { color: #94a4b8; font-size: 12px; }
  .tag { display: inline-block; padding: 3px 8px; border: 1px solid rgba(224,238,255,.2); border-radius: 999px; font: 600 9px/1.4 Consolas, monospace; letter-spacing: .08em; white-space: nowrap; }
  .tag.pass { border-color: rgba(143,220,255,.4); color: #8fdcff; }
  .tag.warn { border-color: rgba(255,215,94,.4); color: #ffd75e; }
  .tag.fail { border-color: rgba(255,113,91,.4); color: #ff715b; }
  .note { margin-top: 22px; color: #66768c; font-size: 11px; font-family: Consolas, monospace; }
  @media (max-width: 640px) {
    body { padding: 24px 12px; }
    .score { align-items: flex-start; flex-direction: column; }
    tbody td:first-child { display: none; }
    thead th:first-child { display: none; }
    table { font-size: 12px; }
  }
  @media print {
    body { padding: 0; background: #fff; color: #111; }
    .score { background: #fff; border-color: #ddd; }
    .dial span { background: #fff; }
    table { background: #fff; border-color: #ddd; }
    thead th { background: #f2f2f2; color: #111; }
    tbody td { border-color: #e4e4e4; }
    tbody td span, .meta, .note { color: #555; }
  }
</style>
</head>
<body>
<div class="wrap">
  <div class="brand">Cybersertex &middot; PC health report</div>
  <h1>$reportTitleHtml</h1>
  <p class="meta">$deviceTitleHtml &middot; $computerHtml &middot; generated $scanTimeHtml</p>

  <div class="score">
    <div class="dial"><span>$scoreText</span></div>
    <div>
      <h2>$verdictHtml</h2>
      <p>Read-only Windows diagnostic. Review warnings before changing hardware or software.</p>
    </div>
  </div>

  <table>
    <thead><tr><th>Area</th><th>Check</th><th>Result</th><th>Notes / next step</th></tr></thead>
    <tbody>
$rowsHtml
    </tbody>
  </table>

  <p class="note">Generated locally by the Cybersertex health check. Nothing was uploaded. Some checks show UNAVAILABLE without administrator rights. This report is a starting point, not a guarantee of hardware condition.</p>
</div>
</body>
</html>
"@

Set-Content -LiteralPath $htmlPath -Value $html -Encoding UTF8

# ------------------------------------------------------------------
# Console summary
# ------------------------------------------------------------------

Write-Host ''
Write-Host 'Cybersertex PC health check' -ForegroundColor Cyan
Write-Host "Score: $scoreText / 100 - $verdict"
Write-Host "CSV:   $csvPath" -ForegroundColor Green
Write-Host "HTML:  $htmlPath" -ForegroundColor Green
Write-Host ''

if ($OpenReport) {
    Start-Process -FilePath $htmlPath
}
