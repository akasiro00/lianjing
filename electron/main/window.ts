import { app, BrowserWindow, Menu, ipcMain } from 'electron';
import type { MenuItemConstructorOptions } from 'electron';
import path from 'path';

let mainWindow: BrowserWindow | null = null;

export function createWindow(): BrowserWindow {
    // 简化窗口配置，避免 ARM64 Linux 上的 NativeImage 问题
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            preload: path.join(__dirname, '../preload.js'),
            // 禁用 GPU 加速和硬件加速
            webgl: false,
            images: true,
            experimentalFeatures: false,
        },
        // 不在 ARM64 Linux 上设置图标，避免 NativeImage 崩溃
        // icon: 暂时省略
        backgroundColor: '#FFFFFF',
        show: false,
    });

    // 窗口准备好后再显示
    mainWindow.once('ready-to-show', () => {
        mainWindow?.show();
    });

    // 加固（审查报告 L-7）：页面不能自行打开新窗口，主框架也不能被导航到应用以外的地址。
    // 即使出现脚本注入，也无法借新窗口或跳转加载外部页面（外部页面同样拿得到 preload 暴露的接口）
    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    const appOrigin = process.env.VITE_DEV_SERVER_URL ? new URL(process.env.VITE_DEV_SERVER_URL).origin : null;
    mainWindow.webContents.on('will-navigate', (event, url) => {
        const allowed = appOrigin ? url.startsWith(`${appOrigin}/`) || url === appOrigin : url.startsWith('file://');
        if (!allowed) event.preventDefault();
    });

    // Load the appropriate URL
    if (process.env.VITE_DEV_SERVER_URL) {
        mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
        mainWindow.webContents.openDevTools();
    } else {
        mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
        // mainWindow.webContents.openDevTools(); // 生产环境默认关闭

        // Anti-Debug: Disable DevTools in production (ENABLED FOR DEBUGGING)
        // mainWindow.webContents.on('devtools-opened', () => {
        //     mainWindow?.webContents.closeDevTools();
        // });

        // Disable keyboard shortcuts for DevTools (DISABLED FOR DEBUGGING)
        /*
        mainWindow.webContents.on('before-input-event', (event, input) => {
            if (input.control && input.shift && input.key.toLowerCase() === 'i') {
                event.preventDefault();
            }
            if (input.key === 'F12') {
                event.preventDefault();
            }
        });
        */
    }

    // Create menu (simplified for now)
    const debugMenuItems: MenuItemConstructorOptions[] = process.env.VITE_DEV_SERVER_URL ? [{
        label: 'Debug',
        submenu: [
            { role: 'reload' },
            { role: 'forceReload' },
            { role: 'toggleDevTools' }
        ]
    }] : [];

    const menu = Menu.buildFromTemplate([
        {
            label: 'File',
            submenu: [
                { label: 'Exit', click: () => { app.quit(); } }
            ]
        },
        ...debugMenuItems
    ]);

    Menu.setApplicationMenu(menu);

    return mainWindow;
}

export function getMainWindow(): BrowserWindow | null {
    return mainWindow;
}

// 处理跳转到主页面的IPC调用
ipcMain.handle('go-to-main-page', async (event) => {
    const sourceWebContents = event.sender;
    const window = BrowserWindow.fromWebContents(sourceWebContents);

    if (window) {
        window.loadFile('index.html');
    }

    return { success: true };
});

// 处理打开工作台的IPC调用
ipcMain.on('open-workbench', (event, options = {}) => {
    const sourceWebContents = event.sender;
    const window = BrowserWindow.fromWebContents(sourceWebContents);

    if (window) {
        window.loadFile('pages/workbench.html').then(() => {
            if (options.activeTab) {
                window.webContents.send('activate-tab', options);
            }
        });
    }
});
