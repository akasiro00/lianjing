/**
 * @file compile-bytenode.js
 * @description Bytenode 编译脚本
 * 将 JavaScript 文件编译为字节码 (.jsc) 以进行代码混淆和保护。
 * @author xq
 * @date 2025-01-16 13:30:00
 */
const bytenode = require('bytenode');
const fs = require('fs');
const path = require('path');
const v8 = require('v8');
let electronApp;
try {
    electronApp = require('electron').app;
} catch (e) {
    // Ignore if not running in electron
}

v8.setFlagsFromString('--no-lazy');

const DIST_DIR = path.join(__dirname, '../dist-electron');
const SYSTEM_ANALYSIS_PLUGIN_DIR = path.join(DIST_DIR, 'main/plugins/system');

function compileDirectory(dir) {
    // 系统分析算法是运行时按文本读取的三文件包，不能替换为 Bytenode loader。
    if (path.resolve(dir) === SYSTEM_ANALYSIS_PLUGIN_DIR) {
        console.log('Skipping Bytenode compilation for system analysis plugin packages');
        return;
    }

    const files = fs.readdirSync(dir);

    for (const file of files) {
        const fullPath = path.join(dir, file);
        const stat = fs.statSync(fullPath);

        if (stat.isDirectory()) {
            compileDirectory(fullPath);
        } else if (file.endsWith('.js')) {
            // Skip preload.js (sandbox) and worker_threads decrypt modules (V8 isolate bytecode compatibility)
            if (
                file === 'preload.js' ||
                file === 'excelDecryptWorker.js' ||
                file === 'decryptCore.js'
            ) {
                console.log(`Skipping compilation for ${file}`);
                continue;
            }

            const outputFile = fullPath.replace(/\.js$/, '.jsc');

            console.log(`正在编译 ${file}...`);

            try {
                bytenode.compileFile({
                    filename: fullPath,
                    output: outputFile,
                    compileAsModule: true
                });

                // 删除原始 JS 文件以防止简单的逆向工程
                fs.unlinkSync(fullPath);

                // 如果它是主入口点，则创建一个同名的加载器 JS 文件
                // 或者调整 require 逻辑。
                // 但是将每个文件替换为加载器效率低下。
                // 更好的策略：将所有内容编译为 .jsc。
                // 用一个加载 .jsc 的微小 shim 替换原始 .js

                // 注意：electron-builder 打包所有内容。
                // 如果我们删除 foo.js 并拥有 foo.jsc，如果它期望 .js，则 'require("./foo")' 可能会失败
                // 除非注册了 bytenode。

                const relativePath = path.basename(outputFile);
                const shimContent = `
"use strict";
require('bytenode');
module.exports = require('./${relativePath}');
`;
                fs.writeFileSync(fullPath, shimContent);

            } catch (err) {
                console.error(`编译 ${file} 时出错:`, err);
            }
        }
    }
}

console.log('开始 Bytenode 编译...');

// 确保 electron/common 被复制到 dist-electron/common
const SRC_COMMON = path.join(__dirname, '../electron/common');
const DEST_COMMON = path.join(DIST_DIR, 'common');

if (fs.existsSync(SRC_COMMON)) {
    console.log(`Copying common config from ${SRC_COMMON} to ${DEST_COMMON}`);
    if (!fs.existsSync(DEST_COMMON)) {
        fs.mkdirSync(DEST_COMMON, { recursive: true });
    }
    // 使用 fs.cpSync (Node v16.7+)
    if (fs.cpSync) {
        fs.cpSync(SRC_COMMON, DEST_COMMON, { recursive: true });
    } else {
        // Fallback for older node checks, though Electron usually has new Node
        // 简易复制实现
        const copyRecursiveSync = function (src, dest) {
            const exists = fs.existsSync(src);
            const stats = exists && fs.statSync(src);
            const isDirectory = exists && stats.isDirectory();
            if (isDirectory) {
                if (!fs.existsSync(dest)) fs.mkdirSync(dest);
                fs.readdirSync(src).forEach(function (childItemName) {
                    copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName));
                });
            } else {
                fs.copyFileSync(src, dest);
            }
        };
        copyRecursiveSync(SRC_COMMON, DEST_COMMON);
    }
}

if (fs.existsSync(DIST_DIR)) {
    compileDirectory(DIST_DIR);
    console.log('编译完成。');
    if (electronApp) {
        electronApp.quit();
    }
    process.exit(0);
} else {
    console.error('未找到 dist-electron 目录！');
    if (electronApp) {
        electronApp.exit(1);
    }
    process.exit(1);
}
