import { ipcMain } from 'electron';
import { container } from '../../di/container';
import { TYPES } from '../../di/types';
import { DataConfigService } from '../../services/DataConfigService';
import { DataMapper } from '../../services/processors/DataMapper';
import { handleIpc } from '../../utils/ipcHelper';

export function registerDataMappingHandlers(): void {
    ipcMain.handle('data:preview-mapping', handleIpc(async (event, {
        dataType,
        mapping,
        columnSplits,
        debitCreditMappings,
        customValues,
        rows,
    }) => {
        if (!rows || !Array.isArray(rows) || rows.length === 0) return [];

        const configService = container.get<DataConfigService>(TYPES.DataConfigService);
        const config = await configService.getDataConfig();
        const typeConfig = config[dataType];

        return rows.map(row => DataMapper.mapRow(
            row,
            mapping,
            customValues,
            typeConfig,
            null,
            columnSplits,
            debitCreditMappings,
        ));
    }));
}
