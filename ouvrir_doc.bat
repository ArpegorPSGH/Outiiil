@echo off
cd /d "%~dp0"
python scripts/serve_doc.py %*
if errorlevel 1 (
    echo.
    echo [ERREUR] Impossible de generer ou d'ouvrir la documentation locale.
    pause
)
