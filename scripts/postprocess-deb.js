#!/usr/bin/env node
/**
 * DEB 包后处理脚本
 * 用于修改已生成的 deb 包内容，添加 GPU 兼容性包装器
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const outputDir = path.join(__dirname, '..', 'dist_electron');

console.log('[DEB-PostProcess] 开始处理 deb 包...');

// 查找所有 deb 文件
const debFiles = [
    path.join(outputDir, 'ljxt_0.0.0_arm64.deb'),
    path.join(outputDir, 'ljxt_0.0.0_amd64.deb'),
];

// GPU 包装器脚本
function createGpuWrapper(exeName) {
    return '#!/bin/bash\n' +
'# ============================================================================\n' +
'# 廉镜系统 - GPU 兼容性启动包装器\n' +
'# ============================================================================\n' +
'\n' +
'REAL_BIN="/opt/廉镜系统/' + exeName + '.real"\n' +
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
'export MESA_LOADER_DRIVER_OVERRIDE=softpipe\n' +
'export GALLIUM_DRIVER=llvmpipe\n' +
'export GDK_BACKEND=x11\n' +
'export MOZ_ENABLE_WAYLAND=0\n' +
'\n' +
'# 启动 Electron\n' +
'exec "$REAL_BIN" "$@" \\\n' +
'    --disable-gpu \\\n' +
'    --disable-gpu-compositing \\\n' +
'    --disable-gpu-rasterization \\\n' +
'    --no-sandbox \\\n' +
'    --disable-dev-shm-usage \\\n' +
'    --ozone-platform=x11 \\\n' +
'    --use-gl=swiftshader\n';
}

debFiles.forEach(debPath => {
    if (!fs.existsSync(debPath)) {
        console.log(`[DEB-PostProcess] 跳过不存在的文件：${debPath}`);
        return;
    }

    console.log(`[DEB-PostProcess] 处理 deb 包：${debPath}`);

    // 创建临时目录
    const tempDir = path.join(outputDir, 'deb-temp-' + path.basename(debPath, '.deb'));
    const extractDir = path.join(tempDir, 'extract');
    const rebuildDir = path.join(tempDir, 'rebuild');

    try {
        // 清理旧目录
        if (fs.existsSync(tempDir)) {
            execSync(`rm -rf "${tempDir}"`);
        }
        fs.mkdirSync(extractDir, { recursive: true });
        fs.mkdirSync(rebuildDir, { recursive: true });

        // 解压 deb 包
        console.log(`[DEB-PostProcess] 解压 deb 包...`);
        execSync(`cd "${extractDir}" && ar x "${debPath}"`, { stdio: 'pipe' });

        // 解压 data.tar
        const dataTar = fs.existsSync(path.join(extractDir, 'data.tar.xz')) 
            ? 'data.tar.xz' 
            : 'data.tar.gz';
        console.log(`[DEB-PostProcess] 解压 ${dataTar}...`);
        execSync(`cd "${extractDir}" && tar -xf "${dataTar}"`, { stdio: 'pipe' });

        // 查找可执行文件
        const optDir = path.join(extractDir, 'opt', '廉镜系统');
        const exeName = 'ljxt';
        const exePath = path.join(optDir, exeName);

        if (!fs.existsSync(exePath)) {
            console.log(`[DEB-PostProcess] 未找到可执行文件：${exePath}`);
            return;
        }

        // 备份并重命名原文件
        console.log(`[DEB-PostProcess] 重命名原可执行文件为 ${exeName}.real`);
        fs.renameSync(exePath, path.join(optDir, `${exeName}.real`));

        // 创建包装器脚本
        const wrapperScript = createGpuWrapper(exeName);
        fs.writeFileSync(exePath, wrapperScript, 'utf8');
        fs.chmodSync(exePath, 0o755);
        console.log(`[DEB-PostProcess] ✓ 已创建 GPU 包装器：${exePath}`);

        // 重新打包
        console.log(`[DEB-PostProcess] 重新打包 deb...`);
        // 使用 gzip 而不是 xz，速度更快
        execSync(`cd "${extractDir}" && tar -czf "${rebuildDir}/data.tar.gz" .`, { stdio: 'pipe' });
        execSync(`cp "${extractDir}/control.tar"* "${rebuildDir}/" 2>/dev/null || true`, { stdio: 'pipe' });
        execSync(`cp "${extractDir}/debian-binary" "${rebuildDir}/" 2>/dev/null || true`, { stdio: 'pipe' });

        // 生成新的 deb
        const newDebName = debPath.replace('.deb', '-gpu.deb');
        execSync(`cd "${rebuildDir}" && ar rcs "${newDebName}" debian-binary control.tar.* data.tar.gz`, { stdio: 'pipe' });

        console.log(`[DEB-PostProcess] ✓ 已生成新的 deb 包：${newDebName}`);

        // 清理临时目录
        execSync(`rm -rf "${tempDir}"`);
        console.log(`[DEB-PostProcess] ✓ 已清理临时目录`);

    } catch (error) {
        console.error(`[DEB-PostProcess] ✗ 处理失败 ${debPath}:`, error.message);
        // 清理临时目录
        try { execSync(`rm -rf "${tempDir}"`); } catch (e) {}
    }
});

console.log('');
console.log('[DEB-PostProcess] 处理完成！');
console.log('===========================================');
console.log('新生成的 deb 包包含 GPU 兼容性包装器');
console.log('安装后会自动禁用 GPU 加速');
console.log('===========================================');
