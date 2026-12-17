/**
 * 跨平台 Electron 启动脚本
 * Windows: 直接启动 electron
 * Linux: 调用 run-electron.sh 脚本（禁用 GPU）
 */

const { spawn } = require('child_process');
const path = require('path');
const os = require('os');

const platform = os.platform();
const scriptDir = __dirname;
const projectRoot = path.join(scriptDir, '..');

// 获取传入的参数（主要是主进程文件路径）
const args = process.argv.slice(2);
const mainPath = args[args.length - 1]; // 最后一个参数是主进程文件

console.log(`[start-electron] Platform: ${platform}`);
console.log(`[start-electron] Main path: ${mainPath}`);

if (platform === 'linux') {
    // Linux: 使用 bash 脚本启动（带 GPU 禁用参数）
    console.log('[start-electron] Starting via run-electron.sh (GPU disabled)');
    const bashScript = path.join(scriptDir, 'run-electron.sh');
    const child = spawn('bash', [bashScript, mainPath], {
        stdio: 'inherit',
        cwd: projectRoot
    });

    child.on('error', (err) => {
        console.error('[start-electron] Failed to start bash script:', err.message);
        process.exit(1);
    });

    child.on('close', (code) => {
        process.exit(code || 0);
    });
} else {
    // Windows/macOS: 直接启动 electron
    console.log('[start-electron] Starting electron directly');
    const electronPath = path.join(projectRoot, 'node_modules', '.bin', 'electron.cmd');
    
    // Windows 需要使用 shell: true 来正确执行 .cmd 文件
    const child = spawn(electronPath, [mainPath], {
        stdio: 'inherit',
        cwd: projectRoot,
        shell: true,
        env: {
            ...process.env,
            VITE_DEV_SERVER_URL: process.env.VITE_DEV_SERVER_URL || ''
        }
    });

    child.on('error', (err) => {
        console.error('[start-electron] Failed to start electron:', err.message);
        process.exit(1);
    });

    child.on('close', (code) => {
        process.exit(code || 0);
    });
}
