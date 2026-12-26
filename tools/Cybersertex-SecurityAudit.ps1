#requires -Version 5.1
<#
.SYNOPSIS
    Cybersertex Security Audit - read-only Windows exposure review.

.DESCRIPTION
    Checks the system-level gaps a browser cannot see: firewall profiles,
    listening ports, SMBv1, Remote Desktop, the guest account, auto-logon,
    UAC, Defender, BitLocker, local administrators, password policy, network
    shares, autoruns and pending updates.

    Nothing is changed and nothing is uploaded. The script writes a CSV file
    and a readable HTML report beside it. Some checks need administrator
    rights; those show UNAVAILABLE without elevation.

.PARAMETER OutputPath
    Folder for the reports. Defaults to the Desktop (or Documents).

.PARAMETER OpenReport
    Open the HTML report when the audit finishes.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\Cybersertex-SecurityAudit.ps1

.EXAMPLE
    .\Cybersertex-SecurityAudit.ps1 -OutputPath C:\Temp\reports -OpenReport
#>

[CmdletBinding()]
param(
    [string]$OutputPath,
    [switch]$OpenReport
)

$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$scanTime = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
$reportBase = "Cybersertex-SecurityAudit-$stamp"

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

$findings = New-Object System.Collections.Generic.List[object]

function Add-Finding {
    param(
        [string]$Category,
        [string]$Check,
        [string]$Result,
        [string]$Detail,
        [string]$Notes = ''
    )

    $findings.Add([pscustomobject]@{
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

function Test-IsAdmin {
    try {
        $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
        $principal = New-Object Security.Principal.WindowsPrincipal($identity)
        return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    } catch {
        return $false
    }
}

$isAdmin = Test-IsAdmin

$os = Get-CimInstance -ClassName Win32_OperatingSystem
$cs = Get-CimInstance -ClassName Win32_ComputerSystem
$deviceName = if ($env:COMPUTERNAME) { $env:COMPUTERNAME } else { 'this PC' }
$osName = if ($os -and $os.Caption) { "$($os.Caption) (build $($os.BuildNumber))" } else { 'Windows' }

$auditMode = if ($isAdmin) {
    'Running with administrator rights.'
} else {
    'Running as a standard user; some checks will be unavailable.'
}

Add-Finding 'Overview' 'Operating system' 'INFO' $osName $deviceName
Add-Finding 'Overview' 'Audit mode' 'INFO' $auditMode 'Close the report when you are done. Nothing was uploaded.'

# ------------------------------------------------------------------
# Network exposure
# ------------------------------------------------------------------

if (Get-Command Get-NetFirewallProfile -ErrorAction SilentlyContinue) {
    $profiles = Get-NetFirewallProfile
    if ($profiles) {
        $disabled = @($profiles | Where-Object { -not $_.Enabled } | ForEach-Object { $_.Name })
        $names = @($profiles | ForEach-Object { "$($_.Name):$(if ($_.Enabled) { 'on' } else { 'off' })" }) -join ', '

        if ($disabled.Count -gt 0) {
            Add-Finding 'Network' 'Windows Firewall' 'FAIL' "The firewall is off for: $($disabled -join ', ')." 'Turn on Windows Firewall for every network profile.'
        } else {
            Add-Finding 'Network' 'Windows Firewall' 'PASS' "The firewall is enabled for all profiles ($names)." 'No action needed.'
        }
    } else {
        Add-Finding 'Network' 'Windows Firewall' 'UNAVAILABLE' 'Firewall status could not be read.' 'Check Windows Security > Firewall & network protection.'
    }
} else {
    Add-Finding 'Network' 'Windows Firewall' 'UNAVAILABLE' 'The firewall cmdlets are not available.' 'Check Windows Security > Firewall & network protection.'
}

if (Get-Command Get-NetTCPConnection -ErrorAction SilentlyContinue) {
    $listeners = @(Get-NetTCPConnection -State Listen)
    if ($listeners.Count -gt 0) {
        $exposed = @($listeners | Where-Object { $_.LocalAddress -notin @('127.0.0.1', '::1') })
        $ports = @($exposed | Select-Object -ExpandProperty LocalPort -Unique | Sort-Object)

        $riskyMap = @{
            21 = 'FTP'; 23 = 'Telnet'; 135 = 'RPC'; 139 = 'NetBIOS'; 445 = 'SMB'
            1433 = 'SQL Server'; 3306 = 'MySQL'; 3389 = 'Remote Desktop'
            5432 = 'PostgreSQL'; 5900 = 'VNC'; 6379 = 'Redis'; 27017 = 'MongoDB'
        }

        $risky = @($ports | Where-Object { $riskyMap.ContainsKey([int]$_) })
        $riskyText = @($risky | ForEach-Object { "$_ ($($riskyMap[[int]$_]))" }) -join ', '

        if ($risky.Count -gt 0) {
            Add-Finding 'Network' 'Listening ports' 'WARN' "$($ports.Count) non-loopback listener(s); risky ports: $riskyText." 'Close services you do not use and restrict the rest with firewall rules.'
        } elseif ($ports.Count -gt 0) {
            Add-Finding 'Network' 'Listening ports' 'PASS' "$($ports.Count) non-loopback listener(s), none on the common high-risk ports." 'Review the list if you did not expect a service to listen.'
        } else {
            Add-Finding 'Network' 'Listening ports' 'PASS' 'No non-loopback TCP listeners were found.' 'No action needed.'
        }
    }
} else {
    Add-Finding 'Network' 'Listening ports' 'UNAVAILABLE' 'The network cmdlets are not available.' 'Run netstat -ano in an elevated prompt for a manual check.'
}

if (Get-Command Get-SmbServerConfiguration -ErrorAction SilentlyContinue) {
    $smb = Get-SmbServerConfiguration
    if ($smb) {
        if ($smb.EnableSMB1Protocol) {
            Add-Finding 'Network' 'SMBv1' 'FAIL' 'SMBv1 is enabled. This protocol has known remote-code-execution flaws.' 'Disable SMBv1 in Windows Features and remove it from any device that does not need it.'
        } else {
            Add-Finding 'Network' 'SMBv1' 'PASS' 'SMBv1 is disabled.' 'No action needed.'
        }

        if ($smb.EnableSMB2Protocol -eq $false) {
            Add-Finding 'Network' 'SMBv2/v3' 'WARN' 'SMB2 is disabled, which forces older and weaker file-sharing behaviour.' 'Enable SMB2/SMB3 and retire any device that still requires SMBv1.'
        }
    }
} else {
    Add-Finding 'Network' 'SMBv1' 'UNAVAILABLE' 'SMB server configuration could not be read.' 'Check Windows Features for SMB 1.0/CIFS File Sharing Support.'
}

$rdpKey = 'HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server'
$rdp = Get-ItemProperty -LiteralPath $rdpKey -Name fDenyTSConnections
if ($null -ne $rdp.fDenyTSConnections) {
    if ([int]$rdp.fDenyTSConnections -eq 0) {
        $nlaKey = 'HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server\WinStations\RDP-Tcp'
        $nla = Get-ItemProperty -LiteralPath $nlaKey -Name UserAuthentication
        $nlaOn = ($nla -and [int]$nla.UserAuthentication -eq 1)

        if ($nlaOn) {
            Add-Finding 'Network' 'Remote Desktop' 'WARN' 'Remote Desktop is enabled with Network Level Authentication.' 'Keep RDP off unless you need it, use a strong password and restrict the source addresses.'
        } else {
            Add-Finding 'Network' 'Remote Desktop' 'FAIL' 'Remote Desktop is enabled without Network Level Authentication.' 'Turn RDP off, or enable NLA and restrict access to trusted addresses.'
        }
    } else {
        Add-Finding 'Network' 'Remote Desktop' 'PASS' 'Remote Desktop is disabled.' 'No action needed.'
    }
} else {
    Add-Finding 'Network' 'Remote Desktop' 'INFO' 'The Remote Desktop setting could not be read.' 'Check Settings > System > Remote Desktop.'
}

# ------------------------------------------------------------------
# Accounts and sign-in
# ------------------------------------------------------------------

if (Get-Command Get-LocalUser -ErrorAction SilentlyContinue) {
    $guest = Get-LocalUser -Name 'Guest'
    if ($guest) {
        if ($guest.Enabled) {
            Add-Finding 'Accounts' 'Guest account' 'FAIL' 'The built-in Guest account is enabled.' 'Disable the Guest account; it allows anonymous local access.'
        } else {
            Add-Finding 'Accounts' 'Guest account' 'PASS' 'The built-in Guest account is disabled.' 'No action needed.'
        }
    } else {
        Add-Finding 'Accounts' 'Guest account' 'PASS' 'No built-in Guest account is present.' 'No action needed.'
    }

    $builtinAdmin = Get-LocalUser -Name 'Administrator'
    if ($builtinAdmin -and $builtinAdmin.Enabled) {
        Add-Finding 'Accounts' 'Built-in Administrator' 'WARN' 'The built-in Administrator account is enabled.' 'Disable it and use a named administrator account instead.'
    } else {
        Add-Finding 'Accounts' 'Built-in Administrator' 'PASS' 'The built-in Administrator account is disabled.' 'No action needed.'
    }
} else {
    Add-Finding 'Accounts' 'Guest account' 'UNAVAILABLE' 'Local user cmdlets are not available on this system.' 'Check Local Users and Groups (lusrmgr.msc).'
    Add-Finding 'Accounts' 'Built-in Administrator' 'UNAVAILABLE' 'Local user cmdlets are not available on this system.' 'Check Local Users and Groups (lusrmgr.msc).'
}

$winlogon = Get-ItemProperty -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon'
if ($winlogon) {
    $autoLogon = ([string]$winlogon.AutoAdminLogon -eq '1')
    $storedPassword = [bool]$winlogon.DefaultPassword

    if ($autoLogon -or $storedPassword) {
        Add-Finding 'Accounts' 'Auto-logon' 'FAIL' 'Automatic sign-in or a stored default password was found.' 'Disable auto-logon and remove stored credentials from the Winlogon key.'
    } else {
        Add-Finding 'Accounts' 'Auto-logon' 'PASS' 'Automatic sign-in is not configured.' 'No action needed.'
    }
} else {
    Add-Finding 'Accounts' 'Auto-logon' 'UNAVAILABLE' 'The Winlogon settings could not be read.' 'Check netplwiz for stored sign-in credentials.'
}

$uac = Get-ItemProperty -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System'
if ($uac -and $null -ne $uac.EnableLUA) {
    $lua = [int]$uac.EnableLUA
    $prompt = if ($null -ne $uac.ConsentPromptBehaviorAdmin) { [int]$uac.ConsentPromptBehaviorAdmin } else { -1 }

    if ($lua -ne 1) {
        Add-Finding 'Accounts' 'User Account Control' 'FAIL' 'UAC is disabled, so every process runs with full administrator rights.' 'Turn UAC back on and restart the device.'
    } elseif ($prompt -eq 0) {
        Add-Finding 'Accounts' 'User Account Control' 'WARN' 'UAC is on, but administrators are elevated without a prompt.' 'Set UAC to prompt for consent or credentials.'
    } else {
        Add-Finding 'Accounts' 'User Account Control' 'PASS' 'UAC is enabled and prompts for elevation.' 'No action needed.'
    }
} else {
    Add-Finding 'Accounts' 'User Account Control' 'UNAVAILABLE' 'UAC settings could not be read.' 'Check User Account Control in Control Panel.'
}

if (Get-Command Get-LocalGroup -ErrorAction SilentlyContinue) {
    $adminSid = New-Object System.Security.Principal.SecurityIdentifier('S-1-5-32-544')
    $adminGroup = Get-LocalGroup -SID $adminSid
    if ($adminGroup) {
        $members = @(Get-LocalGroupMember -Group $adminGroup.Name | ForEach-Object { $_.Name })
        $memberText = if ($members.Count) { $members -join ', ' } else { 'none readable' }

        if ($members.Count -gt 5) {
            Add-Finding 'Accounts' 'Local administrators' 'WARN' "$($members.Count) accounts: $memberText" 'Remove accounts that do not need permanent administrator rights.'
        } else {
            Add-Finding 'Accounts' 'Local administrators' 'INFO' "$($members.Count) account(s): $memberText" 'Review the list and remove accounts that no longer need admin rights.'
        }
    }
} else {
    Add-Finding 'Accounts' 'Local administrators' 'UNAVAILABLE' 'The local group cmdlets are not available.' 'Check Local Users and Groups (lusrmgr.msc).'
}

$netAccounts = & net accounts 2>$null
if ($netAccounts) {
    $minLength = $null
    $lockout = $null

    foreach ($line in $netAccounts) {
        if ($line -match 'Minimum password length:\s+(\d+)') { $minLength = [int]$matches[1] }
        if ($line -match 'Lockout threshold:\s+(.+)') { $lockout = $matches[1].Trim() }
    }

    if ($null -ne $minLength) {
        if ($minLength -lt 8) {
            Add-Finding 'Accounts' 'Password policy' 'WARN' "The minimum password length is $minLength character(s)." 'Set a minimum of 12-14 characters and enable a lockout threshold.'
        } elseif ($lockout -match 'Never|^0$') {
            Add-Finding 'Accounts' 'Password policy' 'WARN' "The minimum length is $minLength, but account lockout is disabled." 'Enable a lockout threshold to slow down password guessing.'
        } else {
            Add-Finding 'Accounts' 'Password policy' 'PASS' "Minimum length $minLength character(s); lockout threshold $lockout." 'No action needed.'
        }
    } else {
        Add-Finding 'Accounts' 'Password policy' 'INFO' 'The password policy could not be parsed from net accounts.' 'Review Local Security Policy > Account Policies.'
    }
} else {
    Add-Finding 'Accounts' 'Password policy' 'UNAVAILABLE' 'The password policy could not be read.' 'Review Local Security Policy > Account Policies.'
}

# ------------------------------------------------------------------
# Protection and encryption
# ------------------------------------------------------------------

if (Get-Command Get-MpComputerStatus -ErrorAction SilentlyContinue) {
    $defender = Get-MpComputerStatus
    if ($defender) {
        if ($defender.RealTimeProtectionEnabled) {
            Add-Finding 'Protection' 'Defender real-time protection' 'PASS' 'Real-time protection is on.' 'No action needed.'
        } else {
            Add-Finding 'Protection' 'Defender real-time protection' 'FAIL' 'Real-time protection is off.' 'Turn it on unless another antivirus is actively protecting the device.'
        }

        if ($null -ne $defender.AntivirusSignatureAge) {
            $age = [int]$defender.AntivirusSignatureAge
            if ($age -gt 7) {
                Add-Finding 'Protection' 'Defender signatures' 'WARN' "Signatures are $age days old." 'Run Windows Update or update the Defender definitions.'
            } else {
                Add-Finding 'Protection' 'Defender signatures' 'PASS' "Signatures are $age day(s) old." 'No action needed.'
            }
        }
    }
} else {
    Add-Finding 'Protection' 'Microsoft Defender' 'UNAVAILABLE' 'Defender status is not available.' 'Check Windows Security manually.'
}

if (Get-Command Get-BitLockerVolume -ErrorAction SilentlyContinue) {
    $systemDrive = $env:SystemDrive
    $volume = Get-BitLockerVolume -MountPoint $systemDrive
    if ($volume) {
        if ($volume.ProtectionStatus -eq 'On') {
            Add-Finding 'Protection' 'BitLocker' 'PASS' "Drive $systemDrive is encrypted and protection is on." 'Keep the recovery key somewhere safe and offline.'
        } elseif ($volume.VolumeStatus -eq 'FullyDecrypted') {
            Add-Finding 'Protection' 'BitLocker' 'WARN' "Drive $systemDrive is not encrypted." 'Turn on BitLocker (or Device Encryption on Home) and store the recovery key safely.'
        } else {
            Add-Finding 'Protection' 'BitLocker' 'WARN' "Drive $systemDrive reports status: $($volume.VolumeStatus) / protection $($volume.ProtectionStatus)." 'Finish enabling encryption and keep the recovery key safe.'
        }
    } else {
        Add-Finding 'Protection' 'BitLocker' 'UNAVAILABLE' 'BitLocker volume details are not available.' 'Open Manage BitLocker to check the system drive.'
    }
} else {
    Add-Finding 'Protection' 'BitLocker' 'UNAVAILABLE' 'The BitLocker cmdlets are not available (common on Windows Home or without elevation).' 'Check Settings > Privacy & security > Device encryption.'
}

# ------------------------------------------------------------------
# Sharing and persistence
# ------------------------------------------------------------------

if (Get-Command Get-SmbShare -ErrorAction SilentlyContinue) {
    $shares = @(Get-SmbShare)
    if ($shares.Count -gt 0) {
        $custom = @($shares | Where-Object { -not $_.Special -and $_.Name -notmatch '\$$' } | ForEach-Object { "$($_.Name) -> $($_.Path)" })

        if ($custom.Count -gt 0) {
            Add-Finding 'Sharing' 'Network shares' 'WARN' "$($custom.Count) custom share(s): $($custom -join ', ')" 'Remove shares you do not need and review their permissions.'
        } else {
            Add-Finding 'Sharing' 'Network shares' 'PASS' 'Only the default administrative shares are present.' 'No action needed.'
        }
    }
} else {
    Add-Finding 'Sharing' 'Network shares' 'UNAVAILABLE' 'The SMB share cmdlets are not available.' 'Run net share in an elevated prompt for a manual check.'
}

$runPaths = @(
    'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Run',
    'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Run',
    'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Run',
    'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\RunOnce'
)
$runEntries = New-Object System.Collections.Generic.List[string]

foreach ($path in $runPaths) {
    if (Test-Path -LiteralPath $path) {
        $properties = Get-ItemProperty -LiteralPath $path
        foreach ($property in $properties.PSObject.Properties) {
            if ($property.Name -like 'PS*') { continue }
            $runEntries.Add("$($property.Name) = $($property.Value)")
        }
    }
}

$startupCommands = @(Get-CimInstance -ClassName Win32_StartupCommand)
$startupEntries = @($startupCommands | ForEach-Object { "$($_.Name) = $($_.Command)" })
$allStartup = @($runEntries) + $startupEntries
$suspicious = @($allStartup | Where-Object { $_ -match '\\Temp\\|\\Downloads\\|powershell|wscript|cscript|mshta' })

if ($suspicious.Count -gt 0) {
    $sample = @($suspicious | Select-Object -First 3) -join ' | '
    Add-Finding 'Persistence' 'Autoruns' 'WARN' "$($suspicious.Count) startup entry/entries point at a script host or a temp/download path. Examples: $sample" 'Confirm each entry is legitimate. Remove anything you do not recognise.'
} elseif ($allStartup.Count -gt 25) {
    Add-Finding 'Persistence' 'Autoruns' 'WARN' "$($allStartup.Count) startup entries are registered." 'Disable apps you do not need at login in Task Manager and Task Scheduler.'
} else {
    Add-Finding 'Persistence' 'Autoruns' 'INFO' "$($allStartup.Count) startup entries are registered." 'Review them if boot time is slow or something starts unexpectedly.'
}

# ------------------------------------------------------------------
# Updates
# ------------------------------------------------------------------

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
    Add-Finding 'Updates' 'Pending reboot' 'WARN' 'Windows has updates or file changes waiting for a restart.' 'Restart when convenient to finish installing them.'
} else {
    Add-Finding 'Updates' 'Pending reboot' 'PASS' 'No pending reboot was detected.' 'No action needed.'
}

$hotfix = Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 1
if ($hotfix -and $hotfix.InstalledOn) {
    $updateAge = [math]::Round(((Get-Date) - $hotfix.InstalledOn).TotalDays)
    $hotfixId = $hotfix.HotFixID
    $installed = $hotfix.InstalledOn.ToString('yyyy-MM-dd')

    if ($updateAge -gt 60) {
        Add-Finding 'Updates' 'Recent update' 'WARN' "The latest installed update is $hotfixId from $installed ($updateAge days ago)." 'Check Windows Update for newer cumulative updates.'
    } else {
        Add-Finding 'Updates' 'Recent update' 'PASS' "Latest installed update: $hotfixId ($installed)." 'No action needed.'
    }
} else {
    Add-Finding 'Updates' 'Recent update' 'INFO' 'Installed update history is not available through Win32_QuickFixEngineering.' 'Check Windows Update in Settings.'
}

# ------------------------------------------------------------------
# Exposure score (lower is better)
# ------------------------------------------------------------------

$scored = @($findings | Where-Object { $_.Result -in @('PASS', 'WARN', 'FAIL') })
$score = $null

if ($scored.Count -gt 0) {
    $values = New-Object System.Collections.Generic.List[double]
    foreach ($item in $scored) {
        switch ($item.Result) {
            'PASS' { $values.Add(0) }
            'WARN' { $values.Add(55) }
            'FAIL' { $values.Add(100) }
        }
    }

    $average = ($values | Measure-Object -Average).Average
    $worst = ($values | Measure-Object -Maximum).Maximum
    $score = [math]::Round(($worst * 0.55) + ($average * 0.45))
}

if ($null -eq $score) {
    $verdict = 'Incomplete'
    $scoreColor = '#718198'
} elseif ($score -le 15) {
    $verdict = 'Hardened'
    $scoreColor = '#8fdcff'
} elseif ($score -le 35) {
    $verdict = 'Low exposure'
    $scoreColor = '#b9e1ff'
} elseif ($score -le 60) {
    $verdict = 'Needs review'
    $scoreColor = '#ffd75e'
} else {
    $verdict = 'High exposure'
    $scoreColor = '#ff715b'
}

$scoreText = if ($null -ne $score) { [string]$score } else { '--' }
$scorePercent = if ($null -ne $score) { [int]$score } else { 0 }
$verdictHtml = ConvertTo-HtmlSafe $verdict
$scanTimeHtml = ConvertTo-HtmlSafe $scanTime
$osNameHtml = ConvertTo-HtmlSafe $osName
$deviceNameHtml = ConvertTo-HtmlSafe $deviceName
$reportTitleHtml = ConvertTo-HtmlSafe "$deviceName security audit"

$counts = @{
    PASS = @($findings | Where-Object { $_.Result -eq 'PASS' }).Count
    WARN = @($findings | Where-Object { $_.Result -eq 'WARN' }).Count
    FAIL = @($findings | Where-Object { $_.Result -eq 'FAIL' }).Count
}

# ------------------------------------------------------------------
# CSV report
# ------------------------------------------------------------------

$csvRows = foreach ($item in $findings) {
    [pscustomobject]@{
        'Scan Time'      = $scanTime
        'Computer'       = $deviceName
        'Operating System' = $osName
        'Exposure Score' = if ($null -ne $score) { $score } else { 'Incomplete' }
        'Verdict'        = $verdict
        'Category'       = $item.Category
        'Check'          = $item.Check
        'Result'         = $item.Result
        'Detail'         = $item.Detail
        'Notes'          = $item.Notes
    }
}

$csvRows | Export-Csv -LiteralPath $csvPath -NoTypeInformation -Encoding UTF8

# ------------------------------------------------------------------
# HTML report
# ------------------------------------------------------------------

$rowsHtml = New-Object System.Text.StringBuilder
foreach ($item in $findings) {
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
<title>Cybersertex security audit - $scanTimeHtml</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 40px 20px; background: #05080e; color: #f2f7ff; font-family: "Segoe UI", Arial, sans-serif; line-height: 1.6; }
  .wrap { max-width: 980px; margin: 0 auto; }
  .brand { color: #b9e1ff; font: 600 11px/1.4 Consolas, monospace; letter-spacing: .16em; text-transform: uppercase; }
  h1 { margin: 10px 0 6px; font-size: clamp(30px, 5vw, 44px); letter-spacing: -.04em; }
  .meta { margin: 0; color: #94a4b8; font-size: 13px; }
  .score { display: flex; align-items: center; gap: 22px; margin: 26px 0 24px; padding: 24px; border: 1px solid rgba(224,238,255,.14); border-radius: 20px; background: linear-gradient(145deg, #0e151f, #080d14); }
  .dial { display: grid; width: 110px; height: 110px; flex: none; place-items: center; border-radius: 50%; background: conic-gradient($scoreColor $scorePercent%, rgba(255,255,255,.08) 0); }
  .dial span { display: grid; width: 84px; height: 84px; place-items: center; border-radius: 50%; background: #090f17; font-size: 30px; font-weight: 600; letter-spacing: -.04em; }
  .score h2 { margin: 0 0 5px; font-size: 24px; letter-spacing: -.03em; }
  .score p { margin: 0; color: #94a4b8; font-size: 13px; }
  .counts { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
  .count { padding: 3px 9px; border: 1px solid rgba(224,238,255,.16); border-radius: 999px; color: #b9c6d8; font: 600 10px/1.4 Consolas, monospace; }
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
  .tag.info { border-color: rgba(185,225,255,.28); color: #b9e1ff; }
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
  <div class="brand">Cybersertex &middot; Security audit</div>
  <h1>$reportTitleHtml</h1>
  <p class="meta">$osNameHtml &middot; $deviceNameHtml &middot; generated $scanTimeHtml</p>

  <div class="score">
    <div class="dial"><span>$scoreText</span></div>
    <div>
      <h2>$verdictHtml</h2>
      <p>Exposure score (lower is better). Read-only audit; no settings were changed and nothing was uploaded.</p>
      <div class="counts">
        <span class="count">PASS $($counts.PASS)</span>
        <span class="count">WARN $($counts.WARN)</span>
        <span class="count">FAIL $($counts.FAIL)</span>
      </div>
    </div>
  </div>

  <table>
    <thead><tr><th>Area</th><th>Check</th><th>Result</th><th>Detail / next step</th></tr></thead>
    <tbody>
$rowsHtml
    </tbody>
  </table>

  <p class="note">Generated locally by the Cybersertex security audit. Some checks show UNAVAILABLE without administrator rights or on Windows Home. This report is a starting point, not a guarantee that the device is secure.</p>
</div>
</body>
</html>
"@

Set-Content -LiteralPath $htmlPath -Value $html -Encoding UTF8

# ------------------------------------------------------------------
# Console summary
# ------------------------------------------------------------------

Write-Host ''
Write-Host 'Cybersertex security audit' -ForegroundColor Cyan
Write-Host "Exposure: $scoreText / 100 - $verdict"
Write-Host "CSV:      $csvPath" -ForegroundColor Green
Write-Host "HTML:     $htmlPath" -ForegroundColor Green
if (-not $isAdmin) {
    Write-Host 'Run as administrator to unlock BitLocker and some account checks.' -ForegroundColor Yellow
}
Write-Host ''

if ($OpenReport) {
    Start-Process -FilePath $htmlPath
}
