param([ValidateSet('Install','Remove')][string]$Action='Install')
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$taskName='MedicalLedger-NightlyBackup'
if($Action -eq 'Remove') {
 Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
 exit
}
$python=(Get-Command python -ErrorAction Stop).Source
$script=Join-Path $PSScriptRoot 'nightly.py'
$taskAction=New-ScheduledTaskAction -Execute $python -Argument "`"$script`"" -WorkingDirectory $root
$trigger=New-ScheduledTaskTrigger -Daily -At '02:00'
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew
$principal=New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $taskName -Action $taskAction -Trigger $trigger -Settings $settings -Principal $principal -Description 'Backup only this Medical Ledger Compose project; keep 14 days.' -Force | Out-Null
Write-Output "Registered $taskName at 02:00 for the current user. Docker Desktop must be running."
