import { ipcMain } from 'electron';
import { container } from '../../di/container';
import { TYPES } from '../../di/types';
import GlobalConfigService from '../../services/GlobalConfigService';
import { handleIpc } from '../../utils/ipcHelper';

const getGlobalConfigService = () => container.get<GlobalConfigService>(TYPES.GlobalConfigService);

export function registerSensitiveFieldConfigHandlers(): void {
    ipcMain.handle('config:get-sensitive-fields', handleIpc(async () => {
        return await getGlobalConfigService().getSensitiveFields();
    }));

    ipcMain.handle('config:save-sensitive-fields', handleIpc(async (event, fields) => {
        return await getGlobalConfigService().saveSensitiveFields(fields);
    }));
}
