param(
  [int]$BackendPort = 3000,
  [int]$FrontendPort = 5173
)

$ErrorActionPreference = "Stop"

$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"
$RuntimeDir = Join-Path $Root ".local"
$BackendLog = Join-Path $RuntimeDir "backend-dev.log"
$FrontendLog = Join-Path $RuntimeDir "frontend-dev.log"
$BackendErr = Join-Path $RuntimeDir "backend-dev.err.log"
$FrontendErr = Join-Path $RuntimeDir "frontend-dev.err.log"

function Say {
  param([string]$Message)
  [Console]::Out.WriteLine($Message)
}

function Test-Http {
  param([string]$Url)
  try {
    $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
    return $response.StatusCode -ge 200 -and $response.StatusCode -lt 500
  } catch {
    return $false
  }
}

function Test-PortAvailable {
  param([int]$Port)
  $listener = $null
  try {
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, $Port)
    $listener.Start()
    return $true
  } catch {
    return $false
  } finally {
    if ($null -ne $listener) {
      $listener.Stop()
    }
  }
}

function Test-PortInUse {
  param([int]$Port)
  try {
    $listener = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($null -ne $listener) {
      return $true
    }
  } catch {
    # Fall through to socket and HTTP checks below.
  }

  if (Test-Http "http://localhost:$Port") {
    return $true
  }
  if (Test-Http "http://127.0.0.1:$Port") {
    return $true
  }

  return -not (Test-PortAvailable $Port)
}

function Find-FreePort {
  param([int]$StartPort)
  $port = $StartPort
  while (Test-PortInUse $port) {
    $port += 1
  }
  return $port
}

function Wait-Http {
  param(
    [string]$Url,
    [int]$Seconds = 30
  )
  $deadline = (Get-Date).AddSeconds($Seconds)
  do {
    if (Test-Http $Url) {
      return $true
    }
    Start-Sleep -Seconds 1
  } while ((Get-Date) -lt $deadline)
  return $false
}

function Start-ManagedProcess {
  param(
    [string]$Name,
    [string]$FilePath,
    [string[]]$ArgumentList,
    [string]$WorkingDirectory,
    [string]$Stdout,
    [string]$Stderr
  )
  Say "Starting $Name..."
  return Start-Process `
    -FilePath $FilePath `
    -ArgumentList $ArgumentList `
    -WorkingDirectory $WorkingDirectory `
    -RedirectStandardOutput $Stdout `
    -RedirectStandardError $Stderr `
    -WindowStyle Hidden `
    -PassThru
}

New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null

if (-not (Test-Path (Join-Path $BackendDir ".env"))) {
  Say "backend/.env not found. Running setup first..."
  & (Join-Path $PSScriptRoot "setup.ps1")
}

$backendUrl = "http://localhost:$BackendPort/api/datasets"

if (Test-Http $backendUrl) {
  Say "Backend API is already running on port $BackendPort. Reusing it."
} else {
  if (Test-PortInUse $BackendPort) {
    throw "Port $BackendPort is in use, but it does not respond as LabelOps API. Free the port and retry."
  }
  $env:PORT = "$BackendPort"
  Start-ManagedProcess "Backend" "npm.cmd" @("run", "dev") $BackendDir $BackendLog $BackendErr | Out-Null
  if (-not (Wait-Http $backendUrl 30)) {
    throw "Backend did not become ready within 30 seconds. See $BackendLog and $BackendErr."
  }
}

if (Test-PortInUse $FrontendPort) {
  $originalPort = $FrontendPort
  $FrontendPort = Find-FreePort ($FrontendPort + 1)
  Say "Frontend port $originalPort is in use. Using $FrontendPort instead."
}

$frontendUrl = "http://127.0.0.1:$FrontendPort"
$env:VITE_LABEL_OPS_API_URL = "/api"
$env:VITE_USE_MOCK = "false"
Start-ManagedProcess "Frontend" "npm.cmd" @("run", "dev", "--", "--port", "$FrontendPort", "--strictPort") $FrontendDir $FrontendLog $FrontendErr | Out-Null
if (-not (Wait-Http $frontendUrl 30)) {
  throw "Frontend did not become ready within 30 seconds. See $FrontendLog and $FrontendErr."
}

Say ""
Say "Development environment is running."
Say "Frontend: $frontendUrl"
Say "Backend:  http://localhost:$BackendPort"
Say "Logs:"
Say "  $BackendLog"
Say "  $BackendErr"
Say "  $FrontendLog"
Say "  $FrontendErr"
Say ""
Say "To stop it, close the matching node/npm processes or restart the terminal session."
