import { ipcMain } from 'electron';
import { container } from '../../di/container';
import { TYPES } from '../../di/types';
import FieldConfigService from '../../services/FieldConfigService';
import { handleIpc } from '../../utils/ipcHelper';

const getFieldConfigService = () => container.get<FieldConfigService>(TYPES.FieldConfigService);

export function registerFieldDisplayConfigHandlers(): void {
    ipcMain.handle('config:get-field-config', handleIpc(async () => {
        return await getFieldConfigService().getFieldConfig();
    }));

    ipcMain.handle('config:save-field-config', handleIpc(async (event, config) => {
        return await getFieldConfigService().saveFieldConfig(config);
    }));

    ipcMain.handle('config:reset-field-config', handleIpc(async () => {
        return await getFieldConfigService().resetFieldConfig();
    }));
}
