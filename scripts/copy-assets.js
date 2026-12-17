/**
 * @file copy-assets.js
 * @description 资源复制脚本
 * 将系统分析算法目录包和通用配置复制到输出目录。
 * @author xq
 * @date 2025-01-16 13:30:00
 */
const fs = require('fs-extra');
const path = require('path');

const srcDir = path.resolve(__dirname, '../electron/main/plugins/system');
const destDir = path.resolve(__dirname, '../dist-electron/main/plugins/system');
const electronDestDir = path.resolve(__dirname, '../dist-electron');
const electronMainDestDir = path.resolve(__dirname, '../dist-electron/main');
const adapterRuntimeDestDir = path.resolve(__dirname, '../dist-electron/main/services/parsers/bank-statement-adapters');
const adapterPackagesDestDir = path.join(adapterRuntimeDestDir, 'packages');
const systemAnalysisPackageFiles = new Set(['manifest.json', 'index.js', 'result.vue']);

function shouldCopySystemPluginAsset(sourcePath) {
    const stat = fs.lstatSync(sourcePath);
    if (stat.isDirectory()) {
        return sourcePath === srcDir || fs.existsSync(path.join(sourcePath, 'manifest.json'));
    }
    return systemAnalysisPackageFiles.has(path.basename(sourcePath))
        && fs.existsSync(path.join(path.dirname(sourcePath), 'manifest.json'));
}

async function copyAssets() {
    try {
        console.log(`正在将系统插件从 ${srcDir} 复制到 ${destDir}...`);

        if (!fs.existsSync(srcDir)) {
            console.warn('未找到源插件目录:', srcDir);
            return;
        }

        // 每次重建后只发布固定三文件目录包，避免旧构建残留。
        await fs.remove(destDir);

        // 确保目标目录存在
        await fs.ensureDir(destDir);

        await fs.copy(srcDir, destDir, {
            filter: shouldCopySystemPluginAsset,
        });

        const retiredModules = [
            'ipc/analysis/analysisPluginExecutionHandlers',
            'ipc/analysis/analysisQueueHandlers',
            'plugins/index',
            'services/AnalysisQueue',
            'services/PluginContext',
            'services/plugin/pluginExecutor',
            'services/plugin/pluginLoader',
            'utils/plugin-sandbox',
        ];
        await Promise.all(retiredModules.flatMap(modulePath => [
            fs.remove(path.join(electronMainDestDir, `${modulePath}.js`)),
            fs.remove(path.join(electronMainDestDir, `${modulePath}.js.map`)),
            fs.remove(path.join(electronMainDestDir, `${modulePath}.jsc`)),
        ]));
        await fs.remove(path.join(electronMainDestDir, 'services/analysis-queue'));
        await fs.remove(path.join(electronDestDir, 'import-adapters'));
        await Promise.all(['js', 'js.map', 'jsc'].map(extension =>
            fs.remove(path.join(electronDestDir, `generateSystemAnalysisFolderPatch.${extension}`)),
        ));

        console.log('系统插件资源复制成功。');

        // tsc 不会删除旧输出，清理已移除的内置银行适配器产物，避免旧包随构建发布。
        await fs.remove(adapterPackagesDestDir);
        await Promise.all([
            fs.remove(path.join(adapterRuntimeDestDir, 'icbcMultiBlockStatementAdapter.js')),
            fs.remove(path.join(adapterRuntimeDestDir, 'icbcMultiBlockStatementAdapter.js.map')),
            fs.remove(path.join(adapterRuntimeDestDir, 'icbcMultiBlockStatementAdapter.jsc')),
            fs.remove(path.join(adapterRuntimeDestDir, 'psbcMixedStatementAdapter.js')),
            fs.remove(path.join(adapterRuntimeDestDir, 'psbcMixedStatementAdapter.js.map')),
            fs.remove(path.join(adapterRuntimeDestDir, 'psbcMixedStatementAdapter.jsc')),
        ]);
    } catch (err) {
        console.error('复制系统插件时出错:', err);
        process.exit(1);
    }

    // 新增：复制 electron/common/DataConfig.json
    try {
        const commonSrc = path.resolve(__dirname, '../electron/common/DataConfig.json');
        const commonDest = path.resolve(__dirname, '../dist-electron/common/DataConfig.json');
        console.log(`正在将 DataConfig.json 从 ${commonSrc} 复制到 ${commonDest}...`);

        await fs.ensureDir(path.dirname(commonDest));
        await fs.copy(commonSrc, commonDest);
        console.log('DataConfig.json 复制成功。');


        // 新增: 复制 electron/common/FieldConfig.json
        const fieldSrc = path.resolve(__dirname, '../electron/common/FieldConfig.json');
        const fieldDest = path.resolve(__dirname, '../dist-electron/common/FieldConfig.json');
        console.log(`正在将 FieldConfig.json 从 ${fieldSrc} 复制到 ${fieldDest}...`);

        await fs.copy(fieldSrc, fieldDest);
        console.log('FieldConfig.json 复制成功。');

    } catch (err) {
        console.error('复制配置资源时出错:', err);
        process.exit(1);
    }
}

if (require.main === module) copyAssets();

module.exports = {
    copyAssets,
    shouldCopySystemPluginAsset,
};
