param(
  [switch]$ResetDatabase
)

$ErrorActionPreference = "Stop"

$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"
$BackendDataDir = Join-Path $BackendDir "data"
$BackendEnv = Join-Path $BackendDir ".env"
$FrontendEnv = Join-Path $FrontendDir ".env"

function Step {
  param([string]$Message)
  Write-Host ""
  Write-Host ("==> " + $Message) -ForegroundColor Cyan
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

Step "Check Node/npm"
Invoke-Native "node --version" { node --version }
Invoke-Native "npm --version" { npm --version }

Step "Install backend dependencies"
Invoke-NativeInDirectory "backend npm install" $BackendDir { npm install }

Step "Install frontend dependencies"
Invoke-NativeInDirectory "frontend npm install" $FrontendDir { npm install }

Step "Write local env files"
New-Item -ItemType Directory -Force -Path $BackendDataDir | Out-Null
$backendEnvLines = New-Object System.Collections.Generic.List[string]
$backendEnvLines.Add("DATABASE_URL=file:../data/labelops.db")
$backendEnvLines.Add("PORT=3000")
$backendEnvLines.Add("NODE_ENV=development")
Set-Content -Encoding UTF8 -Path $BackendEnv -Value $backendEnvLines

$frontendEnvLines = New-Object System.Collections.Generic.List[string]
$frontendEnvLines.Add("VITE_LABEL_OPS_API_URL=/api")
$frontendEnvLines.Add("VITE_USE_MOCK=false")
Set-Content -Encoding UTF8 -Path $FrontendEnv -Value $frontendEnvLines

if ($ResetDatabase.IsPresent) {
  Step "Reset local SQLite database"
  $databaseFiles = Get-ChildItem -Path $BackendDataDir -Filter "labelops.db*" -File -ErrorAction SilentlyContinue
  foreach ($databaseFile in $databaseFiles) {
    Remove-Item -LiteralPath $databaseFile.FullName -Force
  }
}

Step "Run Prisma migration"
Invoke-NativeInDirectory "prisma generate" $BackendDir { npx prisma generate }
Invoke-PrismaMigration

Step "Seed database"
Invoke-NativeInDirectory "seed database" $BackendDir { npx tsx ../scripts/seed.ts }

Write-Host ""
Write-Host "Setup completed." -ForegroundColor Green
Write-Host "Next: npm run dev"
