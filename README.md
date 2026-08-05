# 微信视频号点赞互动系统

自动化微信视频号点赞互动系统，支持多设备管理、实时投屏与任务调度。

## ✨ 功能特性

- 📱 **多设备管理**：同时管理多台安卓设备，批量执行互动任务
- 👍 **自动点赞**：自动浏览视频并执行点赞/观看，可配置点赞数量与观看时长
- 📺 **实时投屏**：通过投屏实时查看设备画面，监控任务执行
- 📊 **任务管理**：创建、监控、停止互动任务，支持任务状态查询
- 🌐 **Web 控制台**：浏览器访问的管理界面，远程操作

## 🏗️ 架构

```
Web 控制台 (浏览器)  ──>  Node.js Server  ──>  ADB  ──>  安卓设备矩阵
                               |
                               +-- interaction_engine (互动引擎)
                               +-- 任务调度 / 状态管理
```

## 🚀 快速开始

### 前置要求

- Node.js >= 14.0.0
- ADB（Android Debug Bridge）
- 安卓设备（已开启 USB 调试）

### 安装

```bash
git clone https://github.com/FisJing/wechat-video-interaction.git
cd wechat-video-interaction
npm install
```

### 配置

1. 确认 ADB 已加入系统环境变量
2. 设备开启 USB 调试并连接
3. 编辑 `device-config.json` 配置设备信息

### 启动

```bash
npm start
# 或
node server.js
```

浏览器访问 http://localhost:3001

## 📡 API 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | /api/devices | 获取设备列表 |
| POST | /api/task | 创建互动任务 |
| GET | /api/tasks | 获取任务列表 |
| GET | /api/task/:taskId | 获取任务状态 |
| DELETE | /api/task/:taskId | 停止任务 |

## 📁 项目结构

```
wechat-video-interaction/
├── server.js              # 主服务器
├── interaction_engine.js  # 互动引擎
├── device-config.json     # 设备配置
├── web/                   # Web 界面
│   └── index.html
└── logs/                  # 日志目录
```

## 🛠️ 技术栈

Node.js · ADB · Scrcpy · Web 控制台

## ⚠️ 注意事项

本项目仅供学习研究，请遵守微信用户协议与相关法律法规，勿用于商业或大规模自动化。

## 📄 License

MIT
