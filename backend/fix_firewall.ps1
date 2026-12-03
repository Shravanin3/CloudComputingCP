# Unblock Node.js on Public/Private profiles and allow port 5000
netsh advfirewall firewall delete rule name="Node.js JavaScript Runtime" dir=in
netsh advfirewall firewall add rule name="Allow Port 5000 Backend" dir=in action=allow protocol=TCP localport=5000 profile=any
netsh advfirewall firewall add rule name="Node.js Backend Allow All" dir=in action=allow program="C:\Program Files\nodejs\node.exe" profile=any
Set-NetConnectionProfile -InterfaceAlias 'Wi-Fi' -NetworkCategory Private -ErrorAction SilentlyContinue
Write-Host "Firewall rules updated successfully!"
Start-Sleep -Seconds 2
