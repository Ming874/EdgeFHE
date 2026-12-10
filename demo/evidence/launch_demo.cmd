@echo off
setlocal
if "%~1"=="" (
    py -B "%~dp0launch_demo.py" mock
    if errorlevel 1 (
        pause
        exit /b 1
    )
    pause
    exit /b 0
)
py -B "%~dp0launch_demo.py" %*
exit /b %errorlevel%
