#!/usr/bin/env node
/**
 * 构建完成后处理脚本
 * 用于修改 electron-builder 打包后的最终可执行文件，添加 GPU 禁用包装器
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// 获取输出目录
const outputDir = path.join(__dirname, '..', 'dist_electron');

console.log('[AfterBuild] 开始处理 Linux 安装包 GPU 兼容性配置...');

// GPU 包装器脚本模板
function createGpuWrapper(exeName) {
    // 使用字符串拼接避免 JavaScript 模板字符串解析 bash 变量
    return '#!/bin/bash\n' +
'# ============================================================================\n' +
'# 廉镜系统 - GPU 兼容性启动包装器\n' +
'# 用于解决 ARM64 Linux (银河麒麟) 上的 GPU 兼容性问题\n' +
'# ============================================================================\n' +
'\n' +
'SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"\n' +
'REAL_BIN="$SCRIPT_DIR/' + exeName + '.real"\n' +
'\n' +
'if [ ! -f "$REAL_BIN" ]; then\n' +
'    echo "错误：找不到实际的可执行文件 $REAL_BIN"\n' +
'    exit 1\n' +
'fi\n' +
'\n' +
'# GPU 禁用环境变量\n' +
'export ELECTRON_DISABLE_GPU=1\n' +
'export DISABLE_HARDWARE_ACCELERATION=1\n' +
'export CHROMIUM_DISABLE_GPU=1\n' +
'export ELECTRON_DISABLE_GPU_PROCESS=1\n' +
'export MESA_LOADER_DRIVER_OVERRIDE=softpipe\n' +
'export GALLIUM_DRIVER=llvmpipe\n' +
'export LLVMPIPE_FORCE_CPU=1\n' +
'export GDK_BACKEND=x11\n' +
'export MOZ_ENABLE_WAYLAND=0\n' +
'export ELECTRON_OZONE_PLATFORM_HINT=x11\n' +
'export DISABLE_WAYLAND=1\n' +
'export DISABLE_VULKAN=1\n' +
'export VK_ICD_FILENAMES=/dev/null\n' +
'\n' +
'# 启动 Electron 并传递 GPU 禁用参数\n' +
'exec "$REAL_BIN" "$@" \\\n' +
'    --disable-gpu \\\n' +
'    --disable-gpu-compositing \\\n' +
'    --disable-gpu-rasterization \\\n' +
'    --disable-gpu-process \\\n' +
'    --disable-software-rasterization \\\n' +
'    --disable-hardware-acceleration \\\n' +
'    --disable-vulkan \\\n' +
'    --disable-vaapi-video-decoder \\\n' +
'    --disable-features=VaapiVideoDecoder,PlatformDecoder,Vulkan,OopRasterization,SkiaRenderer,HardwareAcceleration,AcceleratedVideoDecodeLinux,AcceleratedVideoEncodeLinux,VizDisplayCompositor \\\n' +
'    --no-sandbox \\\n' +
'    --disable-dev-shm-usage \\\n' +
'    --ozone-platform=x11 \\\n' +
'    --use-gl=swiftshader \\\n' +
'    --use-angle=swiftshader\n';
}

// 处理 unpacked 目录
const unpackedDirs = [
    { dir: 'linux-arm64-unpacked', exe: 'ljxt' },
    { dir: 'linux-unpacked', exe: 'ljxt' },
    { dir: 'linux-x64-unpacked', exe: 'ljxt' },
];

unpackedDirs.forEach(({ dir, exe }) => {
    const fullDir = path.join(outputDir, dir);
    if (!fs.existsSync(fullDir)) {
        console.log(`[AfterBuild] 跳过不存在的目录：${fullDir}`);
        return;
    }
    
    console.log(`[AfterBuild] 处理目录：${fullDir}`);
    
    const exePath = path.join(fullDir, exe);
    const backupPath = path.join(fullDir, `${exe}.real`);
    
    if (!fs.existsSync(exePath)) {
        console.log(`[AfterBuild] 未找到可执行文件：${exePath}`);
        return;
    }
    
    try {
        // 检查是否已经处理过
        if (fs.existsSync(backupPath)) {
            console.log(`[AfterBuild] 已处理过，跳过：${exePath}`);
            return;
        }
        
        // 备份原可执行文件
        fs.copyFileSync(exePath, backupPath);
        console.log(`[AfterBuild] ✓ 已备份原可执行文件：${backupPath}`);
        
        // 删除原文件
        fs.unlinkSync(exePath);
        
        // 创建包装器脚本
        const wrapperScript = createGpuWrapper(exe);
        fs.writeFileSync(exePath, wrapperScript, 'utf8');
        fs.chmodSync(exePath, 0o755);
        console.log(`[AfterBuild] ✓ 已创建 GPU 包装器：${exePath}`);
        
    } catch (error) {
        console.error(`[AfterBuild] ✗ 处理失败 ${exePath}:`, error.message);
    }
});

// 处理 AppImage - 需要重新构建
console.log('');
console.log('[AfterBuild] 注意：AppImage 和 deb 包需要使用 wrapper 脚本启动');
console.log('');
console.log('对于 AppImage，建议创建启动脚本:');
console.log('  ./scripts/run-appimage.sh');
console.log('');
console.log('对于已安装的 deb 包，建议创建 /usr/bin 包装器脚本');

console.log('');
console.log('[AfterBuild] 处理完成！');
console.log('===========================================');
console.log('GPU 兼容性配置已完成');
console.log('unpacked 目录中的应用已配置为禁用 GPU 加速');
console.log('===========================================');

// 导出函数供 electron-builder 调用
module.exports = async function(context) {
    // 脚本已经在加载时执行了，这里只是返回
    return {};
};
