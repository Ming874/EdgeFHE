<#
EdgeFHE demo bring-up, from power-on to the verification page, on the cloud PC (Windows PowerShell 5.1).
Step-by-step guide: demo/BRINGUP.md. Manual it follows: demo/README.md sections 7.6-7.10 and 8.1.

usage (repository root, a normal PowerShell window):
  powershell -ExecutionPolicy Bypass -File demo\pc\demo_up.ps1 [-SkipBoard] [-NoBoardJournal] [-BreakJournal]
                                                              [-Config C:\EdgeFHE_demo\console.json] [-BoardPort COM6]

  0  checks: python + pyserial, console.json, dumpcap, serial ports, ports 8765/8790 free, no old efhe-cloud container
  1  Docker Desktop (started and waited for when it is not running) and the cloud image of console.json
  2  the KV260 password, asked once (hidden), kept in this process's environment only, never written anywhere
  3  KV260 over COM6 (demo/pc/board_bringup.py): boot wait, login, clock, demo network, PL load (only after the
     operator types YES), preflight, owner screen files, gateway service, the form full screen on the board monitor
  4  evidence console (8765) in its own window, live mode, new evidence folder; waits for the cloud server to be ready
  5  verification page (8790) in its own window, reading the board's public events over COM6
  6  opens http://127.0.0.1:8790/ in the default browser
Every step stops the script with DEMO_UP_FAILED code=... on the first problem; nothing later is started.
#>
param(
  [switch]$SkipBoard,
  [switch]$NoBoardJournal,
  [switch]$BreakJournal,
  [string]$Config = 'C:\EdgeFHE_demo\console.json',
  [string]$BoardPort = 'COM6'
)
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
Set-Location $Root

function Step($text) { Write-Host ''; Write-Host "== $text" -ForegroundColor Cyan }
function Ok($text) { Write-Host "   OK  $text" -ForegroundColor Green }
function Warn($text) { Write-Host "   !!  $text" -ForegroundColor Yellow }
function Fail($code, $text) {
  Write-Host "DEMO_UP_FAILED code=$code  $text" -ForegroundColor Red
  if (Test-Path Env:KV_PW) { Remove-Item Env:KV_PW }
  exit 1
}
function Listening($port) {
  return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}
function Start-Window($title, $command) {
  # a new PowerShell window that keeps running; the command is passed encoded so that no quoting can break it
  $full = "`$host.UI.RawUI.WindowTitle = '$title'; Set-Location '$Root'; $command"
  $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($full))
  Start-Process powershell -ArgumentList @('-NoExit', '-NoProfile', '-EncodedCommand', $enc) | Out-Null
}

# ------------------------------------------------------------------------------------------------- 0 checks
Step '0  Checks on this PC'
try { $pyv = & python -c "import sys, serial; print(sys.version.split()[0])" 2>&1 } catch { $pyv = '' }
if ($LASTEXITCODE -ne 0 -or -not $pyv) { Fail 'PYTHON' 'python 3.10+ with pyserial is required (pip install pyserial)' }
Ok "python $pyv with pyserial"
if (-not (Test-Path $Config)) { Fail 'CONFIG' "$Config is missing (copy demo\console\console.example.json, README 8.1)" }
$cfg = Get-Content $Config -Raw -Encoding UTF8 | ConvertFrom-Json
Ok "console.json: board_ip=$($cfg.board_ip) image=$($cfg.image) probe=$($cfg.probe_port)"
$dumpcap = Join-Path $env:ProgramFiles 'Wireshark\dumpcap.exe'
if (-not (Test-Path $dumpcap)) { Fail 'DUMPCAP' "$dumpcap is missing (install Wireshark)" }
Ok 'dumpcap present'
$ports = [System.IO.Ports.SerialPort]::GetPortNames()
if (-not $SkipBoard -or -not $NoBoardJournal) {
  if ($ports -notcontains $BoardPort) { Fail 'BOARD_PORT' "$BoardPort not found (micro-USB cable of the KV260); ports: $($ports -join ', ')" }
  Ok "$BoardPort present (KV260 console)"
}
if ($cfg.probe_port) {
  if ($ports -notcontains $cfg.probe_port) { Fail 'PROBE_PORT' "$($cfg.probe_port) not found (energy probe); set probe_port to null to run without it" }
  Ok "$($cfg.probe_port) present (energy probe)"
}
foreach ($p in 8765, 8790) { if (Listening $p) { Fail 'PORT_BUSY' "127.0.0.1:$p is already in use: close the old console or page window first" } }
Ok 'ports 8765 and 8790 free'
if ($cfg.iface -match '\{([0-9A-Fa-f-]+)\}') {
  $nic = Get-NetAdapter -ErrorAction SilentlyContinue | Where-Object { $_.InterfaceGuid -eq "{$($Matches[1])}" }
  if (-not $nic) { Fail 'IFACE' "the capture interface of console.json is not present (plug in the network adapter to the demo router)" }
  if ($nic.Status -ne 'Up') { Fail 'IFACE_DOWN' "$($nic.Name) is $($nic.Status): connect it to the demo router" }
  $pcIps = @(Get-NetIPAddress -InterfaceIndex $nic.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue | ForEach-Object { $_.IPAddress })
  Ok "capture interface $($nic.Name) is up, IPv4 $($pcIps -join ', ')"
  $net = ($cfg.board_ip -split '\.')[0..2] -join '.'
  if (-not ($pcIps | Where-Object { $_.StartsWith("$net.") })) {
    Fail 'PC_NETWORK' "$($nic.Name) has no $net.x address: connect it to the demo router (the board is $($cfg.board_ip))"
  }
  Ok "this PC is on the board's network $net.x"
} else { $pcIps = @(); Warn 'iface of console.json has no GUID; the PC address check is skipped' }

# ------------------------------------------------------------------------------------------------- 1 docker
Step '1  Docker and the cloud image'
& docker info *> $null
if ($LASTEXITCODE -ne 0) {
  $dd = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
  if (-not (Test-Path $dd)) { Fail 'DOCKER' 'Docker Desktop is not installed' }
  Write-Host '   starting Docker Desktop (up to 4 minutes) ...'
  Start-Process $dd | Out-Null
  $t0 = Get-Date
  do { Start-Sleep -Seconds 5; & docker info *> $null } while ($LASTEXITCODE -ne 0 -and ((Get-Date) - $t0).TotalSeconds -lt 240)
  if ($LASTEXITCODE -ne 0) { Fail 'DOCKER' 'Docker Desktop did not become ready within 4 minutes' }
}
Ok 'Docker engine running'
& docker image inspect $cfg.image *> $null
if ($LASTEXITCODE -ne 0) { Fail 'IMAGE' "image $($cfg.image) is missing (README 6.3.2)" }
Ok "image $($cfg.image) present"
$old = & docker ps -a --filter "name=^/$($cfg.container)$" --format '{{.Names}} {{.Status}}'
if ($old) { Fail 'OLD_CONTAINER' "container $old still exists: docker stop $($cfg.container); docker rm $($cfg.container)" }
Ok "no old $($cfg.container) container"

# ------------------------------------------------------------------------------------------------- 2 password
if (-not $SkipBoard -or -not $NoBoardJournal) {
  Step '2  KV260 password (hidden; kept in this window only)'
  $s = Read-Host 'KV260 password for ubuntu' -AsSecureString
  $env:KV_PW = [Net.NetworkCredential]::new('', $s).Password
  if (-not $env:KV_PW) { Fail 'NO_PASSWORD' 'empty password' }
  Ok 'password set for this session'
}

# ------------------------------------------------------------------------------------------------- 3 KV260
if (-not $SkipBoard) {
  Step '3  KV260 (power it on now if it is off; the script waits for it to boot)'
  $go = Read-Host 'If the FPGA design is not loaded yet, may this script load it (README 7.8)? Type YES to allow'
  $bargs = @('-B', 'demo\pc\board_bringup.py', '--port', $BoardPort)
  if ($go -ceq 'YES') { $bargs += '--load-pl' }
  if ($BreakJournal) { $bargs += '--break-journal' }
  $lines = @()
  & python @bargs 2>&1 | ForEach-Object { $l = "$_"; $lines += $l; Write-Host "   $l" }
  if ($LASTEXITCODE -ne 0) {
    $code = ($lines | Select-String 'BOARD_STOP code=(.*)' | Select-Object -Last 1)
    Fail 'BOARD' "$code"
  }
  $gh = ($lines | Select-String 'BOARD_INFO gateway_host=(\S+)' | Select-Object -Last 1)
  if ($gh) {
    $host_ip = $gh.Matches[0].Groups[1].Value
    if ($pcIps.Count -and ($pcIps -notcontains $host_ip)) {
      Fail 'PC_IP' "the board sends to $host_ip but this PC has $($pcIps -join ', ') on the capture interface (DHCP reservation, README 7.6)"
    }
    Ok "board gateway targets this PC ($host_ip)"
  }
  if ($lines -match 'KIOSK_SKIPPED') { Warn 'the form is not on the board monitor (see KIOSK_SKIPPED above); fix the display before the demo (demo/BRINGUP.md)' }
} else { Warn 'KV260 step skipped (-SkipBoard)' }

# ------------------------------------------------------------------------------------------------- 4 evidence console
Step '4  Evidence console 127.0.0.1:8765 (new window; live capture into a new evidence folder)'
$Run = Join-Path $cfg.evidence_root (Get-Date -Format 'yyyyMMdd_HHmmss')
Start-Window 'EdgeFHE evidence console 8765' "python -B demo\console\evidence_console.py --config '$Config' --run '$Run'"
Write-Host "   evidence folder $Run"
$t0 = Get-Date; $state = $null
do {
  Start-Sleep -Seconds 3
  try { $state = Invoke-RestMethod -Uri 'http://127.0.0.1:8765/api/v1/state' -TimeoutSec 3 } catch { $state = $null }
  $srv = if ($state) { $state.status.server.state } else { '' }
} while (@('ready', 'serving', 'idle') -notcontains $srv -and ((Get-Date) - $t0).TotalSeconds -lt 240)
if (@('ready', 'serving', 'idle') -notcontains $srv) { Fail 'CONSOLE' "the cloud server is not ready (state '$srv'); read the evidence console window" }
Ok 'evidence console up, cloud server ready (CPP_E2E_SERVER_READY); forms may be sent from now on'

# ------------------------------------------------------------------------------------------------- 5 verification page
Step '5  Verification page 127.0.0.1:8790 (new window)'
if ($NoBoardJournal) { $flow = "python -B demo\flow\flow_server.py --owner ''" }
else { $flow = "python -B demo\flow\flow_server.py --board-journal $BoardPort" }   # inherits KV_PW from this process
Start-Window 'EdgeFHE verification page 8790' $flow
$t0 = Get-Date; $ok = $false
do {
  Start-Sleep -Seconds 2
  try { $ok = (Invoke-WebRequest -Uri 'http://127.0.0.1:8790/' -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200 } catch { $ok = $false }
} while (-not $ok -and ((Get-Date) - $t0).TotalSeconds -lt 60)
if (-not $ok) { Fail 'FLOW' 'the verification page did not answer; read its window' }
Ok 'verification page up'
if (Test-Path Env:KV_PW) { Remove-Item Env:KV_PW }     # the two windows keep their own copies

# ------------------------------------------------------------------------------------------------- 6 browser
Step '6  Opening http://127.0.0.1:8790/'
Start-Process 'http://127.0.0.1:8790/' | Out-Null
Write-Host ''
Write-Host 'DEMO_UP_READY' -ForegroundColor Green
Write-Host "  owner screen : the KV260 monitor (http://127.0.0.1:8080/ on the board)"
Write-Host "  cloud page   : http://127.0.0.1:8790/"
Write-Host "  evidence     : $Run"
Write-Host '  next         : Wireshark (README 8.2), forms in the order of README 8.3, then seal and verify (README 9)'
