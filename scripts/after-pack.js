#!/usr/bin/env node
/**
 * 构建后处理脚本 (afterPack)
 * 在生成 .deb / AppImage 前，为 Linux 可执行文件包裹银河麒麟 ARM64 / Wayland 兼容性启动脚本
 */

const fs = require('fs');
const path = require('path');

const EXE_NAME = 'lian-jing-system';
const outputDir = path.join(__dirname, '..', 'dist_electron');

function createLinuxWrapperScript(exeName) {
    return (
        '#!/bin/bash\n' +
        '# ============================================================================\n' +
        '# 廉镜系统 - Linux (银河麒麟 ARM64 / Wayland) 兼容性启动包装器\n' +
        '# ============================================================================\n' +
        'SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"\n' +
        'REAL_BIN="$SCRIPT_DIR/' + exeName + '.real"\n' +
        '\n' +
        'if [ ! -f "$REAL_BIN" ]; then\n' +
        '    echo "错误：找不到实际的可执行文件 $REAL_BIN" >&2\n' +
        '    exit 1\n' +
        'fi\n' +
        '\n' +
        '# 若当前工作目录不可写（例如从 /usr/share/applications 或 /opt 启动），切回用户家目录\n' +
        'if [ ! -w "$(pwd)" ] && [ -n "$HOME" ] && [ -d "$HOME" ]; then\n' +
        '    cd "$HOME" || true\n' +
        'fi\n' +
        '\n' +
        'export ELECTRON_DISABLE_SANDBOX=1\n' +
        'export ELECTRON_DISABLE_GPU=1\n' +
        'export DISABLE_HARDWARE_ACCELERATION=1\n' +
        'export CHROMIUM_DISABLE_GPU=1\n' +
        'export GDK_BACKEND=x11\n' +
        'export MOZ_ENABLE_WAYLAND=0\n' +
        'export ELECTRON_OZONE_PLATFORM_HINT=x11\n' +
        '\n' +
        'exec "$REAL_BIN" \\\n' +
        '    --no-sandbox \\\n' +
        '    --disable-gpu \\\n' +
        '    --disable-gpu-compositing \\\n' +
        '    --ozone-platform=x11 \\\n' +
        '    --disable-dev-shm-usage \\\n' +
        '    "$@"\n'
    );
}

function wrapExecutableInDir(dir) {
    if (!dir || !fs.existsSync(dir)) return;

    const exePath = path.join(dir, EXE_NAME);
    const realPath = path.join(dir, `${EXE_NAME}.real`);

    if (!fs.existsSync(exePath)) {
        console.log(`[AfterPack] 未找到可执行文件：${exePath}`);
        return;
    }

    try {
        const header = fs.readFileSync(exePath, 'utf8').slice(0, 64);
        if (header.startsWith('#!/bin/bash')) {
            console.log(`[AfterPack] 已经是包装器脚本，跳过：${exePath}`);
            return;
        }

        if (!fs.existsSync(realPath)) {
            fs.copyFileSync(exePath, realPath);
            fs.chmodSync(realPath, 0o755);
            console.log(`[AfterPack] 已备份原可执行文件：${realPath}`);
        }

        fs.writeFileSync(exePath, createLinuxWrapperScript(EXE_NAME), 'utf8');
        fs.chmodSync(exePath, 0o755);
        console.log(`[AfterPack] 已创建兼容性启动脚本：${exePath}`);
    } catch (error) {
        console.error(`[AfterPack] 处理失败 ${exePath}:`, error.message);
    }

    const desktopName = `${EXE_NAME}.desktop`;
    const desktopPaths = [
        path.join(dir, desktopName),
        path.join(dir, 'resources', 'app.asar.unpacked', desktopName),
    ];

    for (const desktopPath of desktopPaths) {
        if (!fs.existsSync(desktopPath)) continue;
        try {
            let content = fs.readFileSync(desktopPath, 'utf8');
            if (!content.includes('--no-sandbox')) {
                content = content.replace(
                    /^Exec=(.+)$/gm,
                    'Exec=$1 --no-sandbox --disable-gpu --disable-gpu-compositing --ozone-platform=x11'
                );
                fs.writeFileSync(desktopPath, content, 'utf8');
                console.log(`[AfterPack] 已更新 desktop 文件：${desktopPath}`);
            }
        } catch (error) {
            console.error(`[AfterPack] 修改 desktop 文件失败 ${desktopPath}:`, error.message);
        }
    }
}

module.exports = async function afterPack(context) {
    const platformName = context?.electronPlatformName || context?.packager?.platform?.name;
    if (platformName && platformName !== 'linux') {
        return {};
    }

    console.log('[AfterPack] 开始处理 Linux 安装包兼容性配置...');
    const targetDirs = new Set([
        context?.appOutDir,
        path.join(outputDir, 'linux-unpacked'),
        path.join(outputDir, 'linux-arm64-unpacked'),
        path.join(outputDir, 'linux-x64-unpacked'),
    ]);

    for (const dir of targetDirs) {
        wrapExecutableInDir(dir);
    }

    console.log('[AfterPack] Linux 兼容性配置处理完成。');
    return {};
};
