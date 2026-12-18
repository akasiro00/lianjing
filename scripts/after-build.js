#!/usr/bin/env node
/**
 * 构建完成后处理脚本 (afterAllArtifactBuild)
 * 幂等检查并确保 unpacked 目录中的 Linux 可执行文件已包裹兼容性启动脚本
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

function ensureWrappedInDir(dirName, exeName) {
    const fullDir = path.join(outputDir, dirName);
    if (!fs.existsSync(fullDir)) {
        return;
    }

    const exePath = path.join(fullDir, exeName);
    const realPath = path.join(fullDir, `${exeName}.real`);

    if (!fs.existsSync(exePath)) {
        console.log(`[AfterBuild] 未找到可执行文件：${exePath}`);
        return;
    }

    try {
        const header = fs.readFileSync(exePath, 'utf8').slice(0, 64);
        if (header.startsWith('#!/bin/bash')) {
            console.log(`[AfterBuild] 已经是包装器脚本，跳过：${exePath}`);
            return;
        }

        if (!fs.existsSync(realPath)) {
            fs.copyFileSync(exePath, realPath);
            fs.chmodSync(realPath, 0o755);
            console.log(`[AfterBuild] 已备份原可执行文件：${realPath}`);
        }

        fs.writeFileSync(exePath, createLinuxWrapperScript(exeName), 'utf8');
        fs.chmodSync(exePath, 0o755);
        console.log(`[AfterBuild] 已创建兼容性启动脚本：${exePath}`);
    } catch (error) {
        console.error(`[AfterBuild] 处理失败 ${exePath}:`, error.message);
    }
}

module.exports = async function afterAllArtifactBuild() {
    console.log('[AfterBuild] 检查 Linux unpacked 目录兼容性包装器...');
    const unpackedDirs = [
        { dir: 'linux-arm64-unpacked', exe: EXE_NAME },
        { dir: 'linux-unpacked', exe: EXE_NAME },
        { dir: 'linux-x64-unpacked', exe: EXE_NAME },
    ];

    for (const { dir, exe } of unpackedDirs) {
        ensureWrappedInDir(dir, exe);
    }

    console.log('[AfterBuild] 处理完成。');
    return [];
};
