import { ipcMain } from 'electron';
import { handleIpc } from '../../utils/ipcHelper';
import { getAnalysisPluginV1PackageService } from '../../services/analysis-plugin-v1/analysisPluginV1PackageRegistry';
import { systemAnalysisPluginV1Registry } from '../../services/analysis-plugin-v1/systemAnalysisPluginV1Registry';

function getCombinedPluginList(): any[] {
    const plugins = new Map(systemAnalysisPluginV1Registry.list().map(plugin => [plugin.id, plugin]));
    getAnalysisPluginV1PackageService().listInstalled().forEach((plugin) => {
        plugins.set(plugin.id, {
            ...plugin,
            ui: {
                showInAnalysisSidebar: true,
                resultView: { type: 'analysis-plugin-v1', mode: plugin.resultMode },
            },
        });
    });
    return Array.from(plugins.values());
}

export function registerAnalysisPluginCatalogHandlers(): void {
    ipcMain.handle('analysis:get-operators', handleIpc(async () => {
        const plugins = getCombinedPluginList();
        return { success: true, data: plugins };
    }));

    ipcMain.handle('analysis:list-plugins', handleIpc(async () => {
        return getCombinedPluginList();
    }));

    ipcMain.handle('analysis:export-plugin', handleIpc(async (event, pluginId) => {
        // @ts-ignore
        const { PluginExportService } = await import('../../services/PluginExportService');
        return await PluginExportService.exportPlugin(pluginId);
    }));

    ipcMain.handle('analysis:delete-plugin', handleIpc(async (event, pluginId) => {
        if (systemAnalysisPluginV1Registry.getPackage(pluginId)) {
            return { success: false, message: '无法删除系统内置算法' };
        }
        if (getAnalysisPluginV1PackageService().removeInstalled(pluginId)) {
            return { success: true, message: '算法已删除' };
        }
        return { success: false, message: '算法不存在' };
    }));
}
