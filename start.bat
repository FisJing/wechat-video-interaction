@echo off
chcp 65001 >nul
title 视频点赞互动系统

echo ========================================
echo   视频点赞互动系统 - 自动启动
echo ========================================
echo.

cd /d "C:\Users\Lremi\Desktop\wechat-视频互动"

echo 正在启动服务器...
echo 服务将运行在: http://localhost:3001
echo.
node server.js

pause
