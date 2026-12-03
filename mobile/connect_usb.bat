@echo off
echo ====================================================
echo   Connecting Android Device via USB (ADB Reverse)
echo ====================================================

set ADB="C:\Users\PARESH\AppData\Local\Android\Sdk\platform-tools\adb.exe"

%ADB% devices
echo.
echo Forwarding Backend (Port 5000) and Metro (Port 8081)...
%ADB% reverse tcp:5000 tcp:5000
%ADB% reverse tcp:8081 tcp:8081
echo.
echo [SUCCESS] Your phone can now talk directly to http://localhost:5000 via USB cable!
echo Windows Firewall and Wi-Fi issues are completely bypassed.
pause
