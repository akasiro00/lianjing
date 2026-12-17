/**
 * @file main.ts
 * @description Electron 主进程入口文件，负责应用程序生命周期管理、窗口创建和 IPC 注册
 * @author xq
 * @date 2025-01-16 13:30:00
 */

// ============================================================================
// 【关键】环境变量必须在导入 Electron 之前设置
// 针对 EGL/GBM/DRM 缓冲区分配失败问题的全面解决方案
// ============================================================================
if (process.platform === 'linux') {
    // 环境变量方式（最强制，在 Electron 启动前就生效）
    process.env.ELECTRON_DISABLE_GPU = '1';
    process.env.DISABLE_HARDWARE_ACCELERATION = '1';
    process.env.CHROMIUM_DISABLE_GPU = '1';
    
    // Mesa/GBM 相关环境变量
    process.env.LLVMPIPE_FORCE_CPU = '1';
    process.env.MESA_LOADER_DRIVER_OVERRIDE = 'softpipe';
    process.env.GALLIUM_DRIVER = 'llvmpipe';
}

import "reflect-metadata";
import { app, BrowserWindow, dialog, protocol } from 'electron';
import path from 'path';
import fs from 'fs';
import * as logger from './main/utils/logger';
import { GlobalErrorHandler } from './main/utils/GlobalErrorHandler';

// 关闭由于 Vite 开发模式需要 eval 语法而触发的 CSP 安全警告
if (process.env.VITE_DEV_SERVER_URL) {
    process.env['ELECTRON_DISABLE_SECURITY_WARNINGS'] = 'true';
}

// 命令行参数方式（作为环境变量的补充）
if (process.platform === 'linux') {
    const allowNoSandbox = process.env.ELECTRON_DISABLE_SANDBOX === '1';
    app.disableHardwareAcceleration();
    app.commandLine.appendSwitch('disable-gpu');
    app.commandLine.appendSwitch('disable-gpu-compositing');
    app.commandLine.appendSwitch('disable-gpu-rasterization');
    app.commandLine.appendSwitch('disable-software-rasterizer');
    app.commandLine.appendSwitch('disable-dev-shm-usage');
    if (allowNoSandbox) {
        app.commandLine.appendSwitch('disable-gpu-sandbox');
        app.commandLine.appendSwitch('no-sandbox');
        app.commandLine.appendSwitch('disable-setuid-sandbox');
        logger.warn('[Security] Electron sandbox disabled by ELECTRON_DISABLE_SANDBOX=1');
    }
    // 禁用显示合成器，使用简单的软件渲染路径
    app.commandLine.appendSwitch('disable-features', 'VizDisplayCompositor,VaapiVideoDecoder,PlatformDecoder,Vulkan,OopRasterization,SkiaRenderer,HardwareAcceleration,AcceleratedVideoDecodeLinux,AcceleratedVideoEncodeLinux');
    // 使用 X11（避免 Wayland 问题）
    app.commandLine.appendSwitch('ozone-platform', 'x11');
    // 使用 SwiftShader 软件渲染
    app.commandLine.appendSwitch('use-gl', 'swiftshader');
    app.commandLine.appendSwitch('use-angle', 'swiftshader');
}

// 立即设置全局错误处理程序
GlobalErrorHandler.setup();

// 导入模块
import { initDatabase } from './main/database';
import { createWindow } from './main/window';
import { registerCaseHandlers } from './main/ipc/case';
import { registerDataHandlers } from './main/ipc/data';
import { registerFileHandlers } from './main/ipc/file';
import { registerConfigHandlers } from './main/ipc/config';
import './main/ipc/license'; // License IPC
import { registerProfileHandlers } from './main/ipc/profile';
import { setupSchemaHandlers } from './main/ipc/schema';
import { registerAnalysisHandlers } from './main/ipc/analysis';
import { registerSearchHandlers } from './main/ipc/search';
import { registerMoneyHandlers } from './main/ipc/money';
import { registerAIHandlers } from './main/ipc/ai';
import { registerFavoriteHandlers } from './main/ipc/favorite';
import { registerMarkHandlers } from './main/ipc/mark';
import { registerPivotIpc } from './main/ipc/pivot';
import { ExcelDecryptionService } from './main/services/ExcelDecryptionService';
import { container } from './main/di/container';
import { TYPES } from './main/di/types';
import { getBootstrapConfig } from './main/utils/bootstrapConfig';
import { closeAllConnections, getMainKnex } from './main/database/knex';

let appStorageRoot: string | null = null;

const ATOM_ALLOWED_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp']);

function normalizeRoot(rootPath: string): string {
    return path.resolve(rootPath);
}

function isPathInside(childPath: string, parentPath: string): boolean {
    const relative = path.relative(parentPath, childPath);
    return relative === '' || (!!relative && !relative.startsWith('..') && !path.isAbsolute(relative));
}

function getAtomAllowedRoots(): string[] {
    const roots = [
        appStorageRoot,
        path.join(process.cwd(), 'resources'),
        app.isPackaged ? process.resourcesPath : null
    ].filter(Boolean) as string[];

    return roots.map(normalizeRoot);
}

function resolveResourcePath(resourcePath: string): string {
    const relativeResource = resourcePath.replace(/^[/\\]?resources[/\\]?/, '');
    const roots = [
        appStorageRoot,
        process.cwd(),
        app.isPackaged ? process.resourcesPath : null
    ].filter(Boolean) as string[];

    const candidates = roots.map(root => path.join(root, 'resources', relativeResource));
    return candidates.find(candidate => fs.existsSync(candidate)) || candidates[0];
}

function resolveAtomPath(requestUrl: string): string {
    let url = requestUrl.replace(/^atom:\/\//, '');
    url = decodeURI(url);

    if (process.platform === 'win32') {
        if (/^\/[a-zA-Z]:/.test(url)) {
            url = url.slice(1);
        } else if (/^[a-zA-Z]\//.test(url)) {
            url = url.charAt(0) + ':' + url.slice(1);
        }
    }

    if (/^[/\\]?resources[/\\]?/.test(url)) {
        return path.normalize(resolveResourcePath(url));
    }

    return path.normalize(path.isAbsolute(url) ? url : path.resolve(url));
}

// logger.info('=================================');
// logger.info('Application starting...');
// logger.info('App path:', app.getAppPath());
// logger.info('Is packaged:', app.isPackaged);
// logger.info('=================================');

// 注册特权协议 (必须在应用程序准备就绪之前完成)
protocol.registerSchemesAsPrivileged([
    // 不开启 supportFetchAPI：页面只用 <img> 加载照片，禁止脚本用 fetch 读取存储目录里的文件
    { scheme: 'atom', privileges: { secure: true, standard: true } }
]);

// 准备就绪时初始化
app.whenReady().then(async () => {
    try {
        // 注册 'atom' 协议用于本地文件访问
        protocol.registerFileProtocol('atom', (request, callback) => {
            try {
                const filePath = normalizeRoot(resolveAtomPath(request.url));
                const allowed = getAtomAllowedRoots().some(root => isPathInside(filePath, root));

                if (!allowed) {
                    logger.warn(`[AtomProtocol] Blocked path outside allowed roots: ${request.url}`);
                    callback({ error: -10 });
                    return;
                }
                // atom:// 只用于显示人员照片；存储目录里还有案件库、日志等文件，不能经此协议读取
                if (!ATOM_ALLOWED_EXTENSIONS.has(path.extname(filePath).toLowerCase())) {
                    logger.warn(`[AtomProtocol] Blocked non-image file: ${request.url}`);
                    callback({ error: -10 });
                    return;
                }

                logger.info(`[AtomProtocol] Handle: ${request.url} -> ${filePath}`);
                callback(filePath);
            } catch (error) {
                logger.warn('[AtomProtocol] Failed to resolve request', error);
                callback({ error: -2 });
            }
        });

        let storageRoot: string;
        let storageSource: string;

        if (process.env.VITE_DEV_SERVER_URL) {
            storageRoot = path.join(__dirname, '..');
            storageSource = 'Development (dist-electron)';
        } else if (process.env.PORTABLE_EXECUTABLE_DIR) {
            // 便携模式：存储在可执行文件旁边
            storageRoot = path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'data');
            storageSource = 'Portable (Executable Dir)';
        } else {
            // 安装模式：使用 AppData
            storageRoot = app.getPath('userData');
            storageSource = 'Installed (AppData)';
        }

        // 确保数据目录存在
        if (!fs.existsSync(storageRoot)) {
            fs.mkdirSync(storageRoot, { recursive: true });
        }
        appStorageRoot = normalizeRoot(storageRoot);

        logger.info(`[Storage] 根目录初始化: ${storageRoot} (来源: ${storageSource})`);

        // 4. 加载启动配置 (用于自定义主数据库路径)
        const bootstrapConfig = getBootstrapConfig(storageRoot);

        let databasePath = storageRoot; // 默认配置文件路径逻辑 (概念上)
        let effectiveDbDir = storageRoot; // 传递给 initDatabase 的目录

        if (bootstrapConfig && bootstrapConfig.mainDbPath) {
            databasePath = bootstrapConfig.mainDbPath;
            logger.info('使用配置中的自定义主数据库路径:', databasePath);

            // 修正：确保父目录存在，而不是文件路径
            const dbDir = path.dirname(databasePath);
            effectiveDbDir = dbDir; // 更新有效的特定数据库目录

            if (!fs.existsSync(dbDir)) {
                fs.mkdirSync(dbDir, { recursive: true });
            }

            // 清理：如果由于以前的错误导致数据库文件名被创建为目录，则将其删除
            try {
                const stat = fs.statSync(databasePath);
                if (stat.isDirectory()) {
                    logger.warn('检测到目录占用了数据库文件的位置。正在删除目录:', databasePath);
                    fs.rmdirSync(databasePath);
                }
            } catch (e) {
                // 如果路径不存在则忽略错误（正常情况）
            }
        }

        // 专门为数据库传递 storageRoot，与只读的 projectRoot (resources) 分开
        // const projectRoot = path.join(__dirname, '..'); 

        // 清理上次异常退出可能残留的临时解密文件
        await ExcelDecryptionService.cleanupTempRoot();

        // 注意: initDatabase 期望的是 DIRECTORY 路径，而不是文件路径
        await initDatabase(effectiveDbDir);

        // [新增] 从数据库应用日志路径
        try {
            const knex = getMainKnex();
            const logConfig = await knex('global_configs').where('key', 'log_path').first();
            if (logConfig && logConfig.value) {
                logger.info('找到自定义日志路径配置:', logConfig.value);
                logger.setLogPath(logConfig.value);
            }
        } catch (e) {
            logger.warn('加载自定义日志路径失败:', e);
        }

        // 同样在适当的地方更新处理程序以使用 storageRoot
        // 注册 IPC 处理程序
        registerCaseHandlers(storageRoot);
        registerDataHandlers();
        registerFileHandlers();
        registerConfigHandlers(storageRoot);
        registerProfileHandlers();
        setupSchemaHandlers();
        registerAnalysisHandlers();

        // 6. 注册搜索
        registerSearchHandlers();

        // 7. 注册资金分析
        registerMoneyHandlers();

        // 7. 注册 AI
        registerAIHandlers();

        // 8. 注册标记服务
        registerMarkHandlers();
        registerFavoriteHandlers();

        // 9. 注册穿透表 IPC
        registerPivotIpc();

        // 4. 创建主窗口
        createWindow();

    } catch (error: any) {
        logger.error('初始化应用程序失败:', error);
        dialog.showErrorBox('启动失败', `应用初始化失败: ${error.message}\n\n请检查日志以获取详细信息。`);
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});

// before-quit 的回调是异步的，Electron 不会等它：清理（删除临时结果表、关闭数据库连接）可能做到一半进程就退出了。
// 先阻止退出，清理完（或超时）再真正退出（审查报告 L-7）
let quitCleanupDone = false;
let quitCleanupStarted = false;
const QUIT_CLEANUP_TIMEOUT_MS = 10_000;

async function cleanupBeforeQuit(): Promise<void> {
    try {
        // 先清理分析执行注册表（会删除案件库中的临时结果表），再关闭数据库连接
        const { analysisPluginV1ExecutionRegistry } = await import('./main/services/analysis-plugin-v1/analysisPluginV1ExecutionRegistry');
        await analysisPluginV1ExecutionRegistry.cleanupAll();
    } catch (error) {
        logger.error('清理分析执行注册表出错:', error);
    }
    try {
        await ExcelDecryptionService.terminateWorker();
        await ExcelDecryptionService.cleanupTempRoot();
    } catch (error) {
        logger.error('清理文档解密临时目录出错:', error);
    }
    try {
        await closeAllConnections();
        logger.info('所有数据库连接已关闭');
    } catch (error) {
        logger.error('关闭数据库连接出错:', error);
    }
}

app.on('before-quit', (event) => {
    if (quitCleanupDone) return;
    event.preventDefault();
    if (quitCleanupStarted) return;
    quitCleanupStarted = true;
    const timeout = new Promise<void>(resolve => setTimeout(() => {
        logger.warn(`[Quit] 退出前清理超过 ${QUIT_CLEANUP_TIMEOUT_MS}ms，强制退出`);
        resolve();
    }, QUIT_CLEANUP_TIMEOUT_MS));
    void Promise.race([cleanupBeforeQuit(), timeout]).finally(() => {
        quitCleanupDone = true;
        app.quit();
    });
});
