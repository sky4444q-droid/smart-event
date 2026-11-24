@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >/dev/null 2>/dev/null || (echo ยังไม่ได้ติดตั้ง Node.js กรุณาโหลดแบบ LTS จาก https://nodejs.org แล้วเปิดไฟล์นี้ใหม่ & start https://nodejs.org & pause & exit /b)
if not exist node_modules (echo กำลังติดตั้งครั้งแรก รอสักครู่... & call npm install)
echo เปิดเว็บที่ http://localhost:3000 (ปิดหน้าต่างนี้เมื่อเลิกใช้)
start "" http://localhost:3000
call npm run dev
pause
