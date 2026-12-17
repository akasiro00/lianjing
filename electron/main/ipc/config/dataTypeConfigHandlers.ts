import { ipcMain } from 'electron';
import { container } from '../../di/container';
import { TYPES } from '../../di/types';
import { DataConfigService } from '../../services/DataConfigService';
import { handleIpc } from '../../utils/ipcHelper';

const getDataConfigService = () => container.get<DataConfigService>(TYPES.DataConfigService);

async function markSystemDataConfig() {
    const dataConfigService = getDataConfigService();
    const config = await dataConfigService.readConfig();
    const sysConfig = await dataConfigService.getSystemConfigObject();
    const result = JSON.parse(JSON.stringify(config));

    for (const key of Object.keys(result)) {
        const sysType = sysConfig[key];
        if (!sysType) continue;

        result[key].is_system = true;

        if (result[key].fields) {
            const sysFieldKeys = new Set((sysType.fields || []).map((field: any) => field.key));
            result[key].fields.forEach((field: any) => {
                if (sysFieldKeys.has(field.key)) {
                    field.is_system = true;
                }
            });
        }
    }

    return result;
}

export function registerDataTypeConfigHandlers(): void {
    ipcMain.handle('config:get-data-config', handleIpc(async () => {
        return await markSystemDataConfig();
    }));

    ipcMain.handle('config:save-data-type', handleIpc(async (event, { key, typeDef }) => {
        await getDataConfigService().saveDataType(key, typeDef);
        return { success: true };
    }));

    ipcMain.handle('config:delete-data-type', handleIpc(async (event, key) => {
        return await getDataConfigService().deleteDataType(key);
    }));

    ipcMain.handle('config:import-data-type', handleIpc(async (event, sourceValue) => {
        return await getDataConfigService().importDataConfig(sourceValue);
    }));
}
