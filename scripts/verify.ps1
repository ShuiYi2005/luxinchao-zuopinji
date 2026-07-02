param(
  [int]$Port = 3000
)

$ErrorActionPreference = "Stop"

$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"
$RuntimeDir = Join-Path $Root ".local"
$VerifyLog = Join-Path $RuntimeDir "verify-server.log"
$VerifyErr = Join-Path $RuntimeDir "verify-server.err.log"

function Step {
  param([string]$Message)
  Write-Host ""
  Write-Host "==> $Message" -ForegroundColor Cyan
}

function Invoke-Native {
  param(
    [string]$Name,
    [scriptblock]$Command
  )
  & $Command
  if ($LASTEXITCODE -ne 0) {
    throw "$Name failed with exit code $LASTEXITCODE."
  }
}

function Invoke-NativeInDirectory {
  param(
    [string]$Name,
    [string]$Directory,
    [scriptblock]$Command
  )
  Push-Location $Directory
  try {
    Invoke-Native $Name $Command
  } finally {
    Pop-Location
  }
}

function Invoke-PrismaMigration {
  Push-Location $BackendDir
  try {
    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
      $deployOutput = & npx prisma migrate deploy 2>&1
      $deployCode = $LASTEXITCODE
    } finally {
      $ErrorActionPreference = $previousPreference
    }
    if ($deployCode -eq 0) {
      $deployOutput | ForEach-Object { Write-Host $_ }
    } else {
      Write-Host "prisma migrate deploy failed with exit code $deployCode. Running local migration fallback..." -ForegroundColor Yellow
      Invoke-Native "local migration fallback" { npx tsx ../scripts/migrate-local.ts }
    }
  } finally {
    Pop-Location
  }
}

function Invoke-BackendBuild {
  Push-Location $BackendDir
  try {
    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
      $buildOutput = & npm run build 2>&1
      $buildCode = $LASTEXITCODE
    } finally {
      $ErrorActionPreference = $previousPreference
    }
    if ($buildCode -eq 0) {
      $buildOutput | ForEach-Object { Write-Host $_ }
      return
    }

    $buildText = $buildOutput | Out-String
    if ($buildText -match 'EPERM' -and $buildText -match 'query_engine-windows\.dll\.node') {
      Write-Host "Backend build hit a Prisma engine file lock. Running TypeScript build with the existing generated client..." -ForegroundColor Yellow
      Invoke-Native "backend TypeScript build" { npx tsc }
      return
    }

    $buildOutput | ForEach-Object { Write-Host $_ }
    throw "backend build failed with exit code $buildCode."
  } finally {
    Pop-Location
  }
}

function Test-Http {
  param([string]$Url)
  try {
    $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3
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
    # Fall through to socket check below.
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

function Invoke-JsonRequest {
  param(
    [string]$Method,
    [string]$Url,
    $Body = $null,
    [hashtable]$Headers = @{}
  )
  $params = @{
    Method = $Method
    Uri = $Url
    Headers = $Headers
    UseBasicParsing = $true
    TimeoutSec = 10
  }
  if ($null -ne $Body) {
    $params.ContentType = "application/json"
    $params.Body = ($Body | ConvertTo-Json -Depth 10 -Compress)
  }
  Invoke-RestMethod @params
}

function Check {
  param(
    [string]$Description,
    [scriptblock]$Assertion
  )
  if (& $Assertion) {
    Write-Host "  [PASS] $Description" -ForegroundColor Green
    return 0
  }

  Write-Host "  [FAIL] $Description" -ForegroundColor Red
  return 1
}

New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null

if (-not (Test-Path (Join-Path $BackendDir ".env"))) {
  Step "Local env files are missing. Running setup"
  & (Join-Path $PSScriptRoot "setup.ps1")
}

Step "Run backend tests"
Invoke-NativeInDirectory "backend tests" $BackendDir { npm test }

Step "Run frontend tests"
Invoke-NativeInDirectory "frontend tests" $FrontendDir { npm test -- --run }

Step "Build frontend and backend"
Invoke-NativeInDirectory "frontend build" $FrontendDir { npm run build }
Invoke-BackendBuild

Step "Prepare local database"
Invoke-PrismaMigration
Invoke-NativeInDirectory "seed database" $BackendDir { npx tsx ../scripts/seed.ts }

$SmokePort = $Port
if (Test-PortInUse $SmokePort) {
  $SmokePort = Find-FreePort ($Port + 1)
  Write-Host "Port $Port is in use. Using $SmokePort for isolated verify server." -ForegroundColor Yellow
}

$BaseUrl = "http://127.0.0.1:$SmokePort"
$ApiUrl = "$BaseUrl/api/datasets"
$startedProcess = $null

Step "Start temporary production server"
$env:DATABASE_URL = "file:../data/labelops.db"
$env:NODE_ENV = "production"
$env:PORT = "$SmokePort"
$startedProcess = Start-Process `
  -FilePath "node" `
  -ArgumentList "dist/index.js" `
  -WorkingDirectory $BackendDir `
  -RedirectStandardOutput $VerifyLog `
  -RedirectStandardError $VerifyErr `
  -WindowStyle Hidden `
  -PassThru

if (-not (Wait-Http $ApiUrl 30)) {
  throw "Temporary server did not become ready within 30 seconds. See $VerifyLog and $VerifyErr."
}

try {
  Step "Run real HTTP smoke flow"
  $fail = 0
  $adminHeaders = @{ "X-User-Role" = "admin"; "X-Username" = "super_admin" }
  $annotatorHeaders = @{ "X-User-Role" = "annotator"; "X-Username" = "linzhou" }
  $reviewerHeaders = @{ "X-User-Role" = "reviewer"; "X-Username" = "shenlan" }
  $stamp = Get-Date -Format "yyyyMMddHHmmss"

  $homeStatus = (Invoke-WebRequest -Uri "$BaseUrl/" -UseBasicParsing -TimeoutSec 10).StatusCode
  $fail += Check "frontend shell returns HTTP 200" { $homeStatus -eq 200 }

  $dataset = Invoke-JsonRequest "Post" "$BaseUrl/api/datasets" @{
    name = "verify-$stamp"
    description = "PowerShell verify flow"
  } $adminHeaders
  $fail += Check "dataset creation works" { -not [string]::IsNullOrWhiteSpace($dataset.id) }

  $import = Invoke-JsonRequest "Post" "$BaseUrl/api/tasks/import-jsonl" @{
    datasetId = $dataset.id
    jsonlText = '{"input":"PowerShell verify sample","referenceAnswer":"Reference answer","modelAnswer":"Model answer"}'
  } $adminHeaders
  $fail += Check "JSONL import creates one task" { $import.imported -eq 1 }

  $tasks = Invoke-RestMethod -Uri "$BaseUrl/api/tasks?datasetId=$($dataset.id)&page=1&pageSize=1" -UseBasicParsing -TimeoutSec 10
  $taskId = $tasks.tasks[0].id
  $fail += Check "task list returns imported task" { -not [string]::IsNullOrWhiteSpace($taskId) }

  $annotation = Invoke-JsonRequest "Post" "$BaseUrl/api/annotations" @{
    taskId = $taskId
    score = 1
    comment = "verify annotation"
  } $annotatorHeaders
  $fail += Check "annotation moves task to labeled" { $annotation.task.status -eq "labeled" }

  $review = Invoke-JsonRequest "Post" "$BaseUrl/api/reviews" @{
    taskId = $taskId
    decision = "approve"
    comment = "verify review"
  } $reviewerHeaders
  $fail += Check "review approve moves task to reviewed" { $review.task.status -eq "reviewed" }

  $exportResponse = Invoke-WebRequest -Uri "$BaseUrl/api/exports/reviewed-jsonl?datasetId=$($dataset.id)" -Headers $adminHeaders -UseBasicParsing -TimeoutSec 10
  $exportText = if ($exportResponse.Content -is [byte[]]) {
    [System.Text.Encoding]::UTF8.GetString($exportResponse.Content)
  } else {
    [string]$exportResponse.Content
  }
  $fail += Check "reviewed JSONL export contains verify sample" { $exportText -like "*PowerShell verify sample*" }

  try {
    Invoke-WebRequest -Method Delete -Uri "$BaseUrl/api/datasets/$($dataset.id)" -Headers $adminHeaders -UseBasicParsing -TimeoutSec 10 | Out-Null
  } catch {
    Write-Host "Warning: cleanup failed: $($_.Exception.Message)" -ForegroundColor Yellow
  }

  if ($fail -ne 0) {
    throw "verify failed checks: $fail"
  }

  Write-Host ""
  Write-Host "Verify completed: tests, builds, and HTTP smoke flow passed." -ForegroundColor Green
} finally {
  if ($null -ne $startedProcess -and -not $startedProcess.HasExited) {
    Stop-Process -Id $startedProcess.Id -Force
  }
}
