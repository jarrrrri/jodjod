@echo off
rem Run once on the home PC (double-click, then Yes). Starts Ollama at every boot, before anyone logs in, with no window.
set "SELF=%~f0"
fltmc >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath $env:SELF -Verb RunAs"
  exit /b
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText($env:SELF); $m='#PS'+'BODY#'; Invoke-Expression $s.Substring($s.LastIndexOf($m)+$m.Length)"
echo.
pause
exit /b

#PSBODY#
$ErrorActionPreference = 'Stop'
$task = 'QwenAutostart'
$port = 11434
$keep = Join-Path $env:ProgramData 'QwenAutostart'
$moved = Join-Path $keep 'Ollama.lnk'
$swapped = $false
$lnk = $null
$exe = $null

function Get-Models {
  try { return @((Invoke-RestMethod "http://127.0.0.1:$port/api/tags" -TimeoutSec 3).models | ForEach-Object { $_.name }) } catch { return $null }
}

try {
  # 1. Which ollama.exe, and whose account holds the models? The running server knows best.
  $sid = $null
  $p = Get-CimInstance Win32_Process -Filter "Name='ollama.exe'" | Where-Object { $_.ExecutablePath } | Select-Object -First 1
  if ($p) {
    $exe = $p.ExecutablePath
    $sid = (Invoke-CimMethod -InputObject $p -MethodName GetOwnerSid).Sid
  }
  $profiles = @(Get-CimInstance Win32_UserProfile | Where-Object { -not $_.Special })
  if (-not $exe -or -not ($profiles | Where-Object { $_.SID -eq $sid })) {
    foreach ($u in $profiles) {
      $try = Join-Path $u.LocalPath 'AppData\Local\Programs\Ollama\ollama.exe'
      if (Test-Path $try) { $exe = $try; $sid = $u.SID; break }
    }
  }
  $owner = $profiles | Where-Object { $_.SID -eq $sid } | Select-Object -First 1
  if (-not $exe -or -not $owner) { throw 'Ollama was not found on this PC.' }
  $userDir = $owner.LocalPath
  $user = (New-Object Security.Principal.SecurityIdentifier $sid).Translate([Security.Principal.NTAccount]).Value

  $models = $null
  $envKey = "Registry::HKEY_USERS\$sid\Environment"
  if (Test-Path $envKey) { $models = (Get-ItemProperty $envKey).OLLAMA_MODELS }
  if (-not $models) { $models = [Environment]::GetEnvironmentVariable('OLLAMA_MODELS', 'Machine') }
  if (-not $models) { $models = Join-Path $userDir '.ollama\models' }
  $before = Get-Models
  Write-Host "Ollama : $exe"
  Write-Host "Account: $user"
  Write-Host "Models : $models"

  # 2. Background task. S4U = runs without login and stores no password.
  $cmdArgs = '/d /c "set "OLLAMA_HOST=0.0.0.0:{0}"&& set "OLLAMA_MODELS={1}"&& "{2}" serve"' -f $port, $models, $exe
  $action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\cmd.exe" -Argument $cmdArgs
  # The 5-minute trigger restarts it after a crash; it does nothing while the server is running.
  $triggers = @(
    (New-ScheduledTaskTrigger -AtStartup),
    (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5))
  )
  $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType S4U -RunLevel Limited
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero)

  # 3. Swap the login-time tray app for the task, so two servers never fight over the port.
  $lnk = Join-Path $userDir 'AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup\Ollama.lnk'
  if (Test-Path $lnk) {
    New-Item -ItemType Directory -Force $keep | Out-Null
    Move-Item $lnk $moved -Force
  }
  $swapped = $true
  if (Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName $task }
  Get-Process 'ollama app' -ErrorAction SilentlyContinue | Stop-Process -Force
  Get-Process 'ollama' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep 2
  Register-ScheduledTask -TaskName $task -Action $action -Trigger $triggers -Principal $principal -Settings $settings -Force | Out-Null

  # 4. Reachable from the home network only.
  if (-not (Get-NetFirewallRule -Name $task -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -Name $task -DisplayName 'Qwen (Ollama) home network' -Direction Inbound -Action Allow -Protocol TCP -LocalPort $port -RemoteAddress LocalSubnet | Out-Null
  }

  # 5. Prove that the task itself serves the same models.
  Start-ScheduledTask -TaskName $task
  $after = $null
  for ($i = 0; $i -lt 30 -and $null -eq $after; $i++) { Start-Sleep 2; $after = Get-Models }
  if ($null -eq $after) { throw 'The background task started but Ollama did not answer within 60 seconds.' }
  $missing = @($before | Where-Object { $_ -and ($after -notcontains $_) })
  if ($missing.Count) { throw "The background task cannot see these models: $($missing -join ', ')" }

  Write-Host ''
  Write-Host 'SUCCESS - Qwen now starts by itself every time this PC is turned on.' -ForegroundColor Green
  Write-Host "Computer: $env:COMPUTERNAME"
  Write-Host "Models  : $($after -join ', ')"
} catch {
  Write-Host ''
  Write-Host "FAILED - $($_.Exception.Message)" -ForegroundColor Red
  # Put everything back as it was (only if step 3 was reached).
  if ($lnk -and (Test-Path $moved)) { Move-Item $moved $lnk -Force }
  if ($swapped) {
    Stop-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $task -Confirm:$false -ErrorAction SilentlyContinue
    Remove-NetFirewallRule -Name $task -ErrorAction SilentlyContinue
    Get-Process 'ollama' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    $app = Join-Path (Split-Path $exe) 'ollama app.exe'
    if (Test-Path $app) { explorer.exe $app }
  }
  Write-Host 'Ollama was put back the way it was. Send a photo of this window to Claude.'
}
