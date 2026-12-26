# Windows PowerShell, run as the user of the dashboard.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$script = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot 'daily.py')).Path
$name = 'Kadercheck - Tagesdaten'
$who = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$python = (Get-Command python.exe -CommandType Application | Select-Object -First 1).Source
$pythonw = (Resolve-Path -LiteralPath (Join-Path (Split-Path -Parent $python) 'pythonw.exe')).Path
& $python -X utf8 -c "import bs4, sqlite3"
if ($LASTEXITCODE -ne 0) { throw 'Python dependencies missing' }
$existing = Get-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction SilentlyContinue
if ($existing -and ($existing.Actions.WorkingDirectory -ne $root -or $existing.Actions.Arguments -notlike "*$script*")) {
    throw 'Task name already in use'
}
$action = New-ScheduledTaskAction -Execute $pythonw -WorkingDirectory $root -Argument ('-X utf8 "' + $script + '" --if-due')
$triggers = @(
    New-ScheduledTaskTrigger -Daily -At '07:15'
    New-ScheduledTaskTrigger -Daily -At '22:30'
    New-ScheduledTaskTrigger -AtLogOn -User $who
)
$principal = New-ScheduledTaskPrincipal -UserId $who -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -RestartCount 2 -RestartInterval (New-TimeSpan -Minutes 20) -ExecutionTimeLimit (New-TimeSpan -Minutes 6)
Register-ScheduledTask -TaskName $name -TaskPath '\' -Description 'Kadercheck: public Bundesliga data, local SQLite and offline dashboard.' -Action $action -Trigger $triggers -Principal $principal -Settings $settings -Force | Out-Null
Get-ScheduledTaskInfo -TaskPath '\' -TaskName $name | Select-Object TaskName, NextRunTime
