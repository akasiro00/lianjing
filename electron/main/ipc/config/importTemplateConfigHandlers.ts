import { ipcMain } from 'electron';
import { container } from '../../di/container';
import { TYPES } from '../../di/types';
import ImportTemplateService from '../../services/ImportTemplateService';
import { handleIpc } from '../../utils/ipcHelper';

const getImportTemplateService = () => container.get<ImportTemplateService>(TYPES.ImportTemplateService);

export function registerImportTemplateConfigHandlers(): void {
    ipcMain.handle('config:save-import-template', handleIpc(async (event, template) => {
        return await getImportTemplateService().saveImportTemplate(template);
    }));

    ipcMain.handle('config:get-import-templates', handleIpc(async (event, dataType) => {
        return await getImportTemplateService().getImportTemplates(dataType);
    }));

    ipcMain.handle('config:delete-import-template', handleIpc(async (event, id) => {
        return await getImportTemplateService().deleteImportTemplate(id);
    }));
}
