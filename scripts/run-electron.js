/**
 * 廉镜系统 - 跨平台 Electron 启动脚本
 * 为解决 Linux/麒麟系统下的 GPU/显卡驱动兼容性问题，同时兼容 Windows 开发环境。
 */

const { spawn } = require('child_process');
const path = require('path');
const os = require('os');

const isLinux = os.platform() === 'linux';
const projectRoot = path.join(__dirname, '..');
const electronBin = path.join(projectRoot, 'node_modules', '.bin', os.platform() === 'win32' ? 'electron.cmd' : 'electron');

// 基础参数
const args = process.argv.slice(2);

// 环境变量
const env = { ...process.env };

// 仅在 Linux 平台下设置 GPU 禁用参数
if (isLinux) {
  console.log('[RunElectron] 检测到 Linux 平台，应用 GPU 禁用配置以确保麒麟系统稳定性...');
  
  // 环境变量
  Object.assign(env, {
    ELECTRON_DISABLE_GPU: '1',
    DISABLE_HARDWARE_ACCELERATION: '1',
    CHROMIUM_DISABLE_GPU: '1',
    ELECTRON_DISABLE_GPU_PROCESS: '1',
    MESA_LOADER_DRIVER_OVERRIDE: 'softpipe',
    GALLIUM_DRIVER: 'llvmpipe',
    LLVMPIPE_FORCE_CPU: '1',
    DISABLE_VULKAN: '1',
    VK_ICD_FILENAMES: '/dev/null',
    GDK_BACKEND: 'x11',
    MOZ_ENABLE_WAYLAND: '0',
    ELECTRON_OZONE_PLATFORM_HINT: 'x11',
    DISABLE_WAYLAND: '1'
  });

  // 命令行参数
  args.push(
    '--disable-gpu',
    '--disable-gpu-compositing',
    '--disable-gpu-rasterization',
    '--disable-gpu-process',
    '--disable-software-rasterization',
    '--disable-hardware-acceleration',
    '--disable-vulkan',
    '--disable-vaapi-video-decoder',
    '--disable-features=VaapiVideoDecoder,PlatformDecoder,Vulkan,OopRasterization,SkiaRenderer,HardwareAcceleration,AcceleratedVideoDecodeLinux,AcceleratedVideoEncodeLinux,VizDisplayCompositor',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--ozone-platform=x11',
    '--use-gl=swiftshader',
    '--use-angle=swiftshader'
  );
} else {
  console.log(`[RunElectron] 检测到 ${os.platform()} 平台，正常启动 Electron...`);
}

console.log(`[RunElectron] 执行指令: ${electronBin} ${args.join(' ')}`);

const child = spawn(electronBin, args, {
  cwd: projectRoot,
  stdio: 'inherit',
  env,
  shell: os.platform() === 'win32'
});

child.on('close', (code) => {
  process.exit(code);
});

child.on('error', (err) => {
  console.error('[RunElectron] 启动 Electron 失败:', err);
  process.exit(1);
});
