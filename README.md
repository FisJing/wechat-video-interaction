# 微信视频号点赞互动系统

一个用于自动化微信视频号点赞互动的系统，支持多设备管理、实时投屏和任务管理。

## 功能特性

- 📱 **多设备管理** - 支持同时管理多台安卓设备
- 👍 **自动点赞** - 自动浏览视频并点赞
- 📺 **实时投屏** - 实时查看设备屏幕画面
- 📊 **任务管理** - 创建、监控和管理互动任务
- ⚙️ **灵活配置** - 可配置点赞数量、观看时长等参数

## 系统要求

- Node.js >= 14.0.0
- ADB (Android Debug Bridge)
- 安卓设备（已开启USB调试）

## 安装

```bash
# 克隆仓库
git clone https://github.com/FisJing/wechat-video-interaction.git

# 进入项目目录
cd wechat-video-interaction

# 安装依赖
npm install
```

## 配置

1. 确保ADB已安装并配置到系统环境变量
2. 确保设备已开启USB调试模式
3. 修改 `device-config.json` 配置设备信息

## 使用方法

### 启动服务器

```bash
npm start
# 或
node server.js
```

### 访问Web界面

打开浏览器访问：http://localhost:3001

### API接口

- `GET /api/devices` - 获取设备列表
- `POST /api/task` - 创建互动任务
- `GET /api/tasks` - 获取任务列表
- `GET /api/task/:taskId` - 获取任务状态
- `DELETE /api/task/:taskId` - 停止任务

## 项目结构

```
wechat-video-interaction/
├── server.js              # 主服务器文件
├── interaction_engine.js  # 互动引擎
├── device-config.json     # 设备配置
├── package.json          # 项目依赖
├── web/                  # Web界面
│   └── index.html
└── logs/                 # 日志目录
```

## 注意事项

- 本项目仅供学习和研究使用
- 请遵守微信用户协议和相关法律法规
- 不要用于商业用途或大规模自动化操作

## 许可证

MIT License

## 作者

Lremi
