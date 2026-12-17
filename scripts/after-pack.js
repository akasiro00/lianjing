#!/usr/bin/env node
/**
 * 构建后处理脚本
 * 用于修改 electron-builder 打包后的 Linux 启动脚本，添加 GPU 禁用参数
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// 获取输出目录
const outputDir = path.join(__dirname, '..', 'dist_electron');

module.exports = async function(context) {
    console.log('[AfterPack] 开始处理 Linux 安装包 GPU 兼容性配置...');
    console.log('[AfterPack] 当前平台:', context.arch, context.platform?.name);

    // GPU 禁用的环境变量和参数（包装器脚本）
    const gpuWrapperScript = '#!/bin/bash\n' +
'# ============================================================================\n' +
'# 廉镜系统 - GPU 兼容性启动包装器\n' +
'# 用于解决 ARM64 Linux (银河麒麟) 上的 GPU 兼容性问题\n' +
'# ============================================================================\n' +
'\n' +
'# 获取脚本所在目录\n' +
'SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"\n' +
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
'# 查找并执行实际的 Electron 可执行文件\n' +
'ELECTRON_BIN=""\n' +
'# 优先查找备份文件（.backup 或 .real）或其他可执行文件\n' +
'for bin in "$SCRIPT_DIR/ljxt.backup" "$SCRIPT_DIR/ljxt.real" "$SCRIPT_DIR/electron" "$SCRIPT_DIR/"*.bin; do\n' +
'    if [ -f "$bin" ] && [ -x "$bin" ]; then\n' +
'        # 确保不是包装器脚本本身\n' +
'        if ! head -1 "$bin" | grep -q "^#!/bin/bash"; then\n' +
'            ELECTRON_BIN="$bin"\n' +
'            break\n' +
'        fi\n' +
'    fi\n' +
'done\n' +
'\n' +
'if [ -z "$ELECTRON_BIN" ]; then\n' +
'    echo "错误：找不到 Electron 可执行文件"\n' +
'    exit 1\n' +
'fi\n' +
'\n' +
'# 启动 Electron 并传递 GPU 禁用参数\n' +
'exec "$ELECTRON_BIN" "$@" \\\n' +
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

// 处理 unpacked 目录
const unpackedDirs = [
    path.join(outputDir, 'linux-unpacked'),
    path.join(outputDir, 'linux-arm64-unpacked'),
    path.join(outputDir, 'linux-x64-unpacked'),
];

unpackedDirs.forEach(dir => {
    if (fs.existsSync(dir)) {
        console.log(`[AfterPack] 处理目录：${dir}`);
        
        // 查找主可执行文件
        const exeName = 'ljxt';
        const exePath = path.join(dir, exeName);
        const backupPath = path.join(dir, `${exeName}.backup`);
        
        if (fs.existsSync(exePath)) {
            try {
                // 检查是否已经处理过
                if (fs.existsSync(backupPath)) {
                    console.log(`[AfterPack] ⚠️  已处理过，跳过：${exePath}`);
                    return;
                }
                
                // 检查是否是包装器脚本（避免重复处理）
                const firstLine = require('fs').readFileSync(exePath, 'utf8').slice(0, 100);
                if (firstLine.startsWith('#!/bin/bash')) {
                    console.log(`[AfterPack] ⚠️  已经是包装器脚本，跳过：${exePath}`);
                    return;
                }
                
                // 备份原文件
                fs.copyFileSync(exePath, backupPath);
                console.log(`[AfterPack] ✓ 已备份原可执行文件：${backupPath}`);

                // 创建新的包装器脚本
                fs.writeFileSync(exePath, gpuWrapperScript, 'utf8');
                fs.chmodSync(exePath, 0o755);

                console.log(`[AfterPack] ✓ 已创建 GPU 兼容启动脚本：${exePath}`);
            } catch (error) {
                console.error(`[AfterPack] ✗ 处理失败 ${exePath}:`, error.message);
            }
        } else {
            console.log(`[AfterPack] 未找到可执行文件：${exePath}`);
        }
        
        // 处理 .desktop 文件
        const desktopName = 'ljxt.desktop';
        const desktopPaths = [
            path.join(dir, desktopName),
            path.join(dir, 'resources', 'app.asar.unpacked', desktopName),
        ];
        
        desktopPaths.forEach(desktopPath => {
            if (fs.existsSync(desktopPath)) {
                try {
                    let content = fs.readFileSync(desktopPath, 'utf8');
                    
                    // 修改 Exec 行，添加 GPU 禁用环境变量
                    content = content.replace(
                        /Exec=(.+)/g,
                        'Exec=env ELECTRON_DISABLE_GPU=1 DISABLE_HARDWARE_ACCELERATION=1 GDK_BACKEND=x11 MOZ_ENABLE_WAYLAND=0 $1 --disable-gpu --no-sandbox'
                    );
                    
                    fs.writeFileSync(desktopPath, content, 'utf8');
                    console.log(`[AfterPack] ✓ 已修改 desktop 文件：${desktopPath}`);
                } catch (error) {
                    console.error(`[AfterPack] ✗ 修改 desktop 文件失败 ${desktopPath}:`, error.message);
                }
            }
        });
    }
});

// 处理 deb 包
const debDir = path.join(outputDir, 'deb');
if (fs.existsSync(debDir)) {
    console.log('[AfterPack] 检测到 deb 包，需要在安装后处理...');
    // deb 包的处理需要在安装后进行，这里只做提示
}

// 处理 AppImage
const appImageDir = path.join(outputDir, 'appimage');
if (fs.existsSync(appImageDir)) {
    console.log('[AfterPack] 检测到 AppImage，需要在构建前处理...');
}

    console.log('[AfterPack] 处理完成！');
    console.log('');
    console.log('===========================================');
    console.log('GPU 兼容性配置已完成，打包后的应用将自动禁用 GPU 加速');
    console.log('以避免在 ARM64 Linux (银河麒麟) 系统上的崩溃问题');
    console.log('===========================================');
    
    return {};
};

