/**
 * 微信视频号点赞互动引擎
 * 功能：进入关注视频列表，点赞+推荐视频
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

class InteractionEngine {
    constructor(config) {
        this.config = {
            adb: 'adb',
            deviceId: null,
            userId: 0,
            resolution: { width: 1080, height: 2412 },
            positions: {
                // 视频号入口
                discover: [675, 2300],       // 发现按钮
                videoChannel: [326, 500],    // 视频号入口

                // 关注视频
                followTab: [330, 180],       // "关注"按钮

                // 点赞相关
                likeButton: [560, 2270],     // 点赞按钮
                recommendButton: [840, 2270], // 推荐按钮

                // 滑动参数
                swipeStart: [540, 1800],
                swipeEnd: [540, 600]
            },
            logDir: './logs',
            ...config
        };

        // 合并传入的坐标配置
        if (config.positions) {
            this.config.positions = { ...this.config.positions, ...config.positions };
        }

        // 确保日志目录存在
        if (!fs.existsSync(this.config.logDir)) {
            fs.mkdirSync(this.config.logDir, { recursive: true });
        }

        this.stats = {
            likes: 0,
            videosWatched: 0,
            startTime: null
        };

        this.isRunning = false;
        this.shouldStop = false;
    }

    // ============ 基础工具方法 ============

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    adb(cmd) {
        try {
            let fullCmd = this.config.deviceId
                ? `${this.config.adb} -s ${this.config.deviceId} ${cmd}`
                : `${this.config.adb} ${cmd}`;

            return execSync(fullCmd, {
                encoding: 'utf8',
                timeout: 15000
            });
        } catch (e) {
            console.error(`ADB 命令执行失败: ${e.message}`);
            return null;
        }
    }

    tap(x, y) {
        console.log(`  👆 点击: (${x}, ${y})`);
        this.adb(`shell input tap ${x} ${y}`);
    }

    swipe(x1, y1, x2, y2, duration = 400) {
        console.log(`  ⬆️ 滑动: (${x1}, ${y1}) -> (${x2}, ${y2})`);
        this.adb(`shell input swipe ${x1} ${y1} ${x2} ${y2} ${duration}`);
    }

    screenshot(filename) {
        const filepath = path.join(this.config.logDir, filename);
        this.adb(`exec-out screencap -p > "${filepath}"`);
        return filepath;
    }

    // ============ 微信操作 ============

    /**
     * 启动微信
     */
    async launchWeChat() {
        console.log('\n📱 启动微信...');

        this.adb('shell am force-stop com.tencent.mm');
        await this.sleep(2000);

        const userIdFlag = this.config.userId !== 0 ? `--user ${this.config.userId}` : '';
        this.adb(`shell am start ${userIdFlag} -n com.tencent.mm/.ui.LauncherUI`);

        await this.sleep(2000);
        console.log('  ✅ 微信已启动');
    }

    /**
     * 进入视频号
     */
    async enterVideoChannel() {
        console.log('\n📺 进入视频号...');

        const positions = this.config.positions;

        console.log('  点击"发现"...');
        this.tap(...positions.discover);
        await this.sleep(2000);

        console.log('  点击"视频号"...');
        this.tap(...positions.videoChannel);
        await this.sleep(5000);  // 进入视频号后等待5秒

        console.log('  ✅ 已进入视频号');
    }

    /**
     * 点击"关注"按钮，进入关注视频界面
     */
    async clickFollowTab() {
        console.log('\n👥 点击"关注"按钮...');

        const positions = this.config.positions;

        this.tap(...positions.followTab);
        await this.sleep(2000);

        console.log('  ✅ 已进入关注视频界面');
    }

    /**
     * 点赞并推荐当前视频
     */
    async likeAndRecommendVideo() {
        const positions = this.config.positions;

        console.log('  👍 点赞当前视频...');
        this.tap(...positions.likeButton);
        await this.sleep(2000);

        console.log('  ⭐ 推荐当前视频...');
        this.tap(...positions.recommendButton);
        await this.sleep(2000);

        this.stats.likes++;
        console.log(`  ✅ 点赞+推荐成功 (总点赞: ${this.stats.likes})`);

        return true;
    }

    /**
     * 滑动到下一个视频
     */
    async swipeToNextVideo() {
        const positions = this.config.positions;

        const startX = positions.swipeStart[0];
        const startY = positions.swipeStart[1];
        const endY = positions.swipeEnd[1];

        this.swipe(startX, startY, startX, endY, 400);
        await this.sleep(2000);

        this.stats.videosWatched++;
    }

    /**
     * 随机延迟
     */
    async randomDelay(minMs = 1000, maxMs = 3000) {
        const delay = minMs + Math.random() * (maxMs - minMs);
        await this.sleep(delay);
    }

    // ============ 任务执行 ============

    /**
     * 执行点赞任务
     * @param {Object} task 任务配置
     */
    async runLikeTask(task) {
        const {
            targetCount = 10,      // 目标点赞数量
            watchTime = 5000,      // 观看时长（毫秒）
            onProgress = null      // 进度回调
        } = task;

        console.log('\n========================================');
        console.log('🎯 开始执行点赞任务');
        console.log(`   目标点赞数量: ${targetCount}`);
        console.log(`   观看时长: ${watchTime / 1000} 秒`);
        console.log('========================================\n');

        this.isRunning = true;
        this.shouldStop = false;
        this.stats = {
            likes: 0,
            videosWatched: 0,
            startTime: Date.now()
        };

        try {
            // 步骤1: 启动微信
            await this.launchWeChat();

            // 步骤2: 进入视频号
            await this.enterVideoChannel();

            // 步骤3: 点击"关注"按钮
            await this.clickFollowTab();

            // 步骤4: 开始点赞循环
            for (let i = 0; i < targetCount; i++) {
                // 检查是否需要停止
                if (this.shouldStop) {
                    console.log('\n⚠️ 任务已手动停止');
                    break;
                }

                console.log(`\n--- 📹 视频 ${i + 1}/${targetCount} ---`);

                try {
                    // 1. 观看视频
                    const actualWatchTime = watchTime + (Math.random() * 2000 - 1000);
                    console.log(`  观看 ${(actualWatchTime / 1000).toFixed(1)} 秒...`);
                    await this.sleep(Math.max(1000, actualWatchTime));

                    // 2. 点赞 + 推荐
                    await this.likeAndRecommendVideo();

                    // 3. 滑动到下一个视频
                    await this.swipeToNextVideo();

                    // 4. 随机延迟
                    await this.randomDelay(1000, 2000);

                    // 5. 进度回调
                    if (onProgress) {
                        onProgress({
                            current: i + 1,
                            total: targetCount,
                            stats: { ...this.stats },
                            progress: Math.round(((i + 1) / targetCount) * 100)
                        });
                    }

                } catch (error) {
                    console.error(`  ❌ 视频 ${i + 1} 处理失败:`, error.message);
                    await this.swipeToNextVideo();
                }
            }

            const elapsed = Math.round((Date.now() - this.stats.startTime) / 1000);

            console.log('\n========================================');
            console.log('✅ 任务完成！');
            console.log(`   点赞成功: ${this.stats.likes}`);
            console.log(`   观看总数: ${this.stats.videosWatched}`);
            console.log(`   耗时: ${elapsed}秒`);
            console.log('========================================\n');

            return {
                success: true,
                stats: this.stats,
                elapsed
            };

        } catch (error) {
            console.error('\n❌ 任务执行失败:', error.message);

            this.screenshot(`error_${Date.now()}.png`);

            return {
                success: false,
                error: error.message,
                stats: this.stats
            };
        } finally {
            this.isRunning = false;
        }
    }

    /**
     * 停止任务
     */
    stop() {
        console.log('\n⚠️ 正在停止任务...');
        this.shouldStop = true;
    }

    /**
     * 获取状态
     */
    getStatus() {
        return {
            isRunning: this.isRunning,
            stats: this.stats
        };
    }
}

module.exports = InteractionEngine;
