# Launches CareerPulse AI Backend (FastAPI :8000) and Frontend (Next.js :3000)
Write-Host "Starting CareerPulse AI..." -ForegroundColor Cyan

Start-Process pwsh -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location 'd:\Hackhathon\backend'; & 'd:\Hackhathon\.tools\uv\uv.exe' run --no-sync uvicorn app.main:app --reload --port 8000"
)

Start-Process pwsh -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location 'd:\Hackhathon\frontend'; npm run dev"
)

Write-Host "Backend API Docs : http://localhost:8000/docs" -ForegroundColor Green
Write-Host "Frontend App     : http://localhost:3000" -ForegroundColor Green
