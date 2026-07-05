# Google Cloud Run Deployment Script for AI Research Assistant
# Requires Google Cloud SDK (gcloud) installed and configured

Write-Host "==============================================" -ForegroundColor Cyan
Write-Host "Google Cloud Run Deployment - AI Research Assistant" -ForegroundColor Cyan
Write-Host "==============================================" -ForegroundColor Cyan

# 1. Check Authentication
Write-Host "Checking Google Cloud authentication status..." -ForegroundColor Yellow
$authAccounts = gcloud.cmd auth list --format="value(account)" 2>$null
if (-not $authAccounts) {
    Write-Host "No authenticated account found. Starting Google Cloud login..." -ForegroundColor Yellow
    gcloud.cmd auth login
} else {
    Write-Host "Authenticated as: $authAccounts" -ForegroundColor Green
}

# 2. Check and select Project
$currentProject = gcloud.cmd config get-value project 2>$null
if (-not $currentProject -or $currentProject -eq "(unset)") {
    Write-Host "No active Google Cloud project configured." -ForegroundColor Yellow
    $projectId = Read-Host "Please enter your Google Cloud Project ID"
    if (-not $projectId) {
        Write-Error "Project ID is required. Exiting."
        exit
    }
    gcloud.cmd config set project $projectId
    $currentProject = $projectId
} else {
    Write-Host "Using active project: $currentProject" -ForegroundColor Green
}

# 3. Prompt for GEMINI_API_KEY
$geminiApiKey = Read-Host "Please enter your GEMINI_API_KEY (leave empty to configure later or keep existing)"
if ($geminiApiKey) {
    $env_vars = "GEMINI_API_KEY=$geminiApiKey"
} else {
    $env_vars = ""
}

# 4. Enable required GCP Services
Write-Host "Enabling Cloud Run and Cloud Build APIs..." -ForegroundColor Yellow
gcloud.cmd services enable run.googleapis.com cloudbuild.googleapis.com

# 5. Deploy Backend
Write-Host "Deploying FastAPI backend to Cloud Run..." -ForegroundColor Yellow
$region = "us-central1"

if ($env_vars) {
    gcloud.cmd run deploy research-backend `
        --source ./backend `
        --region $region `
        --allow-unauthenticated `
        --set-env-vars=$env_vars
} else {
    gcloud.cmd run deploy research-backend `
        --source ./backend `
        --region $region `
        --allow-unauthenticated
}

# 6. Retrieve Backend URL
$backendUrl = gcloud.cmd run services describe research-backend --region $region --format="value(status.url)"
if (-not $backendUrl) {
    Write-Error "Failed to retrieve backend URL. Exiting."
    exit
}
Write-Host "Backend deployed successfully at: $backendUrl" -ForegroundColor Green

# 7. Deploy Frontend
$apiUrl = "$backendUrl/api"
Write-Host "Deploying Next.js frontend to Cloud Run with API URL: $apiUrl..." -ForegroundColor Yellow

gcloud.cmd run deploy research-frontend `
    --source ./frontend `
    --region $region `
    --allow-unauthenticated `
    --build-arg="NEXT_PUBLIC_API_URL=$apiUrl"

$frontendUrl = gcloud.cmd run services describe research-frontend --region $region --format="value(status.url)"
Write-Host "==============================================" -ForegroundColor Green
Write-Host "Deployment completed successfully!" -ForegroundColor Green
Write-Host "Frontend URL: $frontendUrl" -ForegroundColor Green
Write-Host "Backend URL: $backendUrl" -ForegroundColor Green
Write-Host "==============================================" -ForegroundColor Green
