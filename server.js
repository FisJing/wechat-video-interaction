/**
 * 微信视频号点赞互动系统 - 服务端
 * 支持 Web 管理界面 + ADB 设备管理 + 实时投屏
 */

const WebSocket = require('ws');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const InteractionEngine = require('./interaction_engine');

// 配置
const PORT = 3001;
const ADB_PATH = 'adb';

// 数据存储
const devices = new Map();
const tasks = new Map();
const deviceQueues = new Map();
const screenClients = new Map();
const screenStreamStatus = new Map();
const taskEngines = new Map();

// 视频发布系统地址
const PUBLISH_SERVER = 'http://localhost:3000';

// 设备配置缓存
let deviceConfig = {};

// 从视频发布系统获取设备配置
async function fetchDevicesFromPublishServer() {
    return new Promise((resolve) => {
        http.get(`${PUBLISH_SERVER}/api/devices`, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const result = JSON.parse(data);
                    if (result.devices) {
                        // 转换格式
                        const config = {};
                        Object.keys(result.devices).forEach(id => {
                            const d = result.devices[id];
                            config[id] = {
                                alias: d.alias || id.split(':')[0],
                                description: d.description || '',
                                online: d.status === 'online',
                                positions: {
                                    discover: [675, 2300],
                                    videoChannel: [326, 500],
                                    likeButton: [960, 2100],
                                    swipeStart: [540, 1800],
                                    swipeEnd: [540, 600]
                                }
                            };
                        });
                        deviceConfig = config;
                        resolve(config);
                    } else {
                        resolve({});
                    }
                } catch (e) {
                    console.error('解析设备数据失败:', e.message);
                    resolve({});
                }
            });
        }).on('error', (e) => {
            console.error('获取设备列表失败:', e.message);
            resolve({});
        });
    });
}

// ============ ADB 设备管理 ============

async function autoConnectADBDevices() {
    console.log('\n🔗 从视频发布系统获取设备列表...');

    // 先从发布系统获取设备
    await fetchDevicesFromPublishServer();

    if (Object.keys(deviceConfig).length === 0) {
        console.log('⚠️ 没有发现设备\n');
        return;
    }

    console.log(`📋 发现 ${Object.keys(deviceConfig).length} 台设备`);

    const connectedDevices = [];

    Object.keys(deviceConfig).forEach(deviceId => {
        if (deviceId.includes(':5555') || deviceId.match(/^\d+\.\d+\.\d+\.\d+:/)) {
            try {
                console.log(`   连接: ${deviceId} (${deviceConfig[deviceId].alias || '未命名'})`);
                const result = execSync(`${ADB_PATH} connect ${deviceId}`, { encoding: 'utf8', timeout: 10000 });
                if (result.includes('connected')) {
                    console.log(`   ✅ 已连接: ${deviceId}`);
                    connectedDevices.push(deviceId);
                } else {
                    console.log(`   ⚠️ 连接失败: ${deviceId} - ${result.trim()}`);
                }
            } catch (e) {
                console.log(`   ❌ 连接错误: ${deviceId} - ${e.message}`);
            }
        }
    });

    if (connectedDevices.length > 0) {
        console.log(`\n✅ 已自动连接 ${connectedDevices.length} 台 ADB 设备\n`);
    } else {
        console.log('\n⚠️ 没有可连接的 ADB 设备\n');
    }
}

function getDeviceScreenshot(deviceId) {
    const tempFile = path.join(__dirname, `temp_screen_${Date.now()}.png`);
    try {
        execSync(`${ADB_PATH} -s ${deviceId} exec-out screencap -p > "${tempFile}"`, { timeout: 5000 });
        const imageBuffer = fs.readFileSync(tempFile);
        return imageBuffer.toString('base64');
    } catch (e) {
        return null;
    } finally {
        // 无论成功失败，都删除临时文件
        try {
            if (fs.existsSync(tempFile)) {
                fs.unlinkSync(tempFile);
            }
        } catch (e) {
            // 忽略删除错误
        }
    }
}

// ============ HTTP 服务器 ============

const server = http.createServer((req, res) => {
    // 设置 CORS 头
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS, PUT');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    // API: 获取设备列表（从视频发布系统获取）
    if (req.url === '/api/devices' && req.method === 'GET') {
        // 转发请求到视频发布系统
        http.get(`${PUBLISH_SERVER}/api/devices`, (publishRes) => {
            let data = '';
            publishRes.on('data', chunk => data += chunk);
            publishRes.on('end', () => {
                try {
                    const result = JSON.parse(data);
                    if (result.devices) {
                        const deviceList = Object.keys(result.devices).map(id => ({
                            id,
                            alias: result.devices[id].alias || id.split(':')[0],
                            description: result.devices[id].description || '',
                            online: result.devices[id].status === 'online'
                        }));
                        // 更新本地缓存
                        fetchDevicesFromPublishServer();
                        res.writeHead(200, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ success: true, devices: deviceList }));
                    } else {
                        res.writeHead(200, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ success: false, devices: [] }));
                    }
                } catch (e) {
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: false, message: e.message }));
                }
            });
        }).on('error', (e) => {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, message: '无法连接到视频发布系统' }));
        });
        return;
    }

    // API: 更新设备配置（代理到视频发布系统）
    if (req.url.match(/^\/api\/device-config\/.+/) && req.method === 'PUT') {
        const deviceId = decodeURIComponent(req.url.split('/').pop());
        let body = '';

        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
            // 转发请求到视频发布系统
            const options = {
                hostname: 'localhost',
                port: 3000,
                path: `/api/device-config/${encodeURIComponent(deviceId)}`,
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json'
                }
            };

            const proxyReq = http.request(options, (proxyRes) => {
                let responseData = '';
                proxyRes.on('data', chunk => { responseData += chunk; });
                proxyRes.on('end', () => {
                    res.writeHead(proxyRes.statusCode, { 'Content-Type': 'application/json' });
                    res.end(responseData);
                });
            });

            proxyReq.on('error', (e) => {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: false, message: '无法连接到视频发布系统' }));
            });

            proxyReq.write(body);
            proxyReq.end();
        });
        return;
    }

    // API: 创建互动任务
    if (req.url === '/api/task' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
            try {
                const data = JSON.parse(body);
                const { deviceId, targetCount, watchTime, userId } = data;

                if (!deviceId || !deviceConfig[deviceId]) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: false, message: '设备不存在' }));
                    return;
                }

                const taskId = `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const task = {
                    taskId,
                    deviceId,
                    targetCount: targetCount || 10,
                    watchTime: watchTime || 5000,
                    userId: userId || 0,  // 0=机主微信, 999=微信分身
                    status: 'pending',
                    progress: 0,
                    stats: { likes: 0, videosWatched: 0 },
                    createdAt: Date.now()
                };

                tasks.set(taskId, task);

                // 异步执行任务
                executeTask(taskId, task);

                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: true, taskId }));
            } catch (error) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: false, message: error.message }));
            }
        });
        return;
    }

    // API: 获取所有任务列表
    if (req.url === '/api/tasks' && req.method === 'GET') {
        const taskList = [];
        tasks.forEach((task, taskId) => {
            taskList.push({
                taskId: task.taskId,
                deviceId: task.deviceId,
                userId: task.userId,
                targetCount: task.targetCount,
                watchTime: task.watchTime,
                status: task.status,
                progress: task.progress,
                stats: task.stats,
                createdAt: task.createdAt
            });
        });
        // 按创建时间倒序排列
        taskList.sort((a, b) => b.createdAt - a.createdAt);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, tasks: taskList }));
        return;
    }

    // API: 获取任务状态
    if (req.url.match(/^\/api\/task\/.+/) && req.method === 'GET') {
        const taskId = req.url.split('/').pop();
        if (tasks.has(taskId)) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, task: tasks.get(taskId) }));
        } else {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, message: '任务不存在' }));
        }
        return;
    }

    // API: 停止任务
    if (req.url.match(/^\/api\/task\/.+/) && req.method === 'DELETE') {
        const taskId = req.url.split('/').pop();
        if (taskEngines.has(taskId)) {
            const engine = taskEngines.get(taskId);
            engine.stop();
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, message: '任务已停止' }));
        } else {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, message: '任务不存在或已完成' }));
        }
        return;
    }

    // 静态文件服务
    let filePath = req.url === '/' ? '/web/index.html' : req.url;
    filePath = path.join(__dirname, filePath);

    const ext = path.extname(filePath);
    const contentTypes = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg'
    };

    const contentType = contentTypes[ext] || 'text/plain';

    fs.readFile(filePath, (err, content) => {
        if (err) {
            res.writeHead(404);
            res.end('404 Not Found');
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content);
        }
    });
});

// ============ WebSocket 服务器 ============

const wss = new WebSocket.Server({ server });

wss.on('connection', (ws, req) => {
    console.log('📱 WebSocket 客户端已连接');

    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);

            // 订阅投屏
            if (data.type === 'subscribe_screen' && data.deviceId) {
                if (!screenClients.has(data.deviceId)) {
                    screenClients.set(data.deviceId, new Set());
                }
                screenClients.get(data.deviceId).add(ws);
                ws.deviceId = data.deviceId;

                // 启动投屏流
                startScreenStream(data.deviceId);
            }

            // 取消订阅
            if (data.type === 'unsubscribe_screen' && data.deviceId) {
                if (screenClients.has(data.deviceId)) {
                    screenClients.get(data.deviceId).delete(ws);
                    if (screenClients.get(data.deviceId).size === 0) {
                        stopScreenStream(data.deviceId);
                    }
                }
            }

        } catch (e) {
            console.error('WebSocket 消息处理错误:', e.message);
        }
    });

    ws.on('close', () => {
        if (ws.deviceId && screenClients.has(ws.deviceId)) {
            screenClients.get(ws.deviceId).delete(ws);
            if (screenClients.get(ws.deviceId).size === 0) {
                stopScreenStream(ws.deviceId);
            }
        }
    });
});

// ============ 投屏功能 ============

function startScreenStream(deviceId) {
    if (screenStreamStatus.has(deviceId) && screenStreamStatus.get(deviceId).running) {
        return;
    }

    console.log(`📺 启动投屏: ${deviceId}`);
    screenStreamStatus.set(deviceId, { running: true });

    const streamLoop = () => {
        if (!screenStreamStatus.has(deviceId) || !screenStreamStatus.get(deviceId).running) {
            return;
        }

        const base64Image = getDeviceScreenshot(deviceId);

        if (base64Image && screenClients.has(deviceId)) {
            const message = JSON.stringify({
                type: 'screen',
                deviceId,
                image: base64Image
            });

            screenClients.get(deviceId).forEach(client => {
                if (client.readyState === WebSocket.OPEN) {
                    client.send(message);
                }
            });
        }

        setTimeout(streamLoop, 500);
    };

    streamLoop();
}

function stopScreenStream(deviceId) {
    if (screenStreamStatus.has(deviceId)) {
        console.log(`📺 停止投屏: ${deviceId}`);
        screenStreamStatus.get(deviceId).running = false;
        screenStreamStatus.delete(deviceId);
    }
}

// ============ 任务执行 ============

async function executeTask(taskId, task) {
    // 确保设备配置是最新的
    await fetchDevicesFromPublishServer();

    const device = deviceConfig[task.deviceId];

    if (!device) {
        task.status = 'failed';
        task.error = '设备配置不存在';
        return;
    }

    // 为每个任务创建独立的日志目录
    const taskLogDir = path.join(__dirname, 'logs', taskId);

    const engine = new InteractionEngine({
        deviceId: task.deviceId,
        userId: task.userId || 0,  // 0=机主微信, 999=微信分身
        resolution: { width: 1080, height: 2412 },
        logDir: taskLogDir
    });

    taskEngines.set(taskId, engine);
    task.status = 'running';

    // 显示任务信息
    const wechatType = task.userId === 999 ? '微信分身' : '机主微信';
    console.log(`\n▶️ 任务 ${taskId} 开始执行`);
    console.log(`   设备: ${task.deviceId}`);
    console.log(`   微信: ${wechatType}`);
    console.log(`   目标: ${task.targetCount} 个视频`);

    try {
        const result = await engine.runLikeTask({
            targetCount: task.targetCount,
            watchTime: task.watchTime,
            onProgress: (progress) => {
                task.progress = progress.progress;
                task.stats = progress.stats;
            }
        });

        task.status = result.success ? 'completed' : 'failed';
        task.result = result;

    } catch (error) {
        task.status = 'failed';
        task.error = error.message;
    } finally {
        taskEngines.delete(taskId);
    }
}

// ============ 启动服务器 ============

server.listen(PORT, async () => {
    console.log(`\n🚀 微信视频号点赞互动系统已启动`);
    console.log(`📍 访问地址: http://localhost:${PORT}`);
    console.log(`📋 视频发布系统: http://localhost:3000`);
    console.log(`\n📋 功能说明:`);
    console.log(`   - Web 管理界面: http://localhost:${PORT}`);
    console.log(`   - 设备管理: 共用视频发布系统设备`);
    console.log(`   - 创建任务: 设置点赞数量和观看时长`);
    console.log(`   - 实时投屏: 查看设备屏幕实时画面\n`);

    // 自动连接 ADB 设备
    await autoConnectADBDevices();
});

// 处理进程退出
process.on('SIGINT', () => {
    console.log('\n\n👋 正在关闭服务器...');
    server.close(() => {
        console.log('✅ 服务器已关闭');
        process.exit(0);
    });
});
