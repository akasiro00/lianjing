import { ipcMain } from 'electron';
import { container } from '../../di/container';
import { TYPES } from '../../di/types';
import { PivotTableService } from '../../services/PivotTableService';
import { handleIpc } from '../../utils/ipcHelper';

export function registerAnalysisPivotFilterHandlers(): void {
    ipcMain.handle('analysis:get-pivot-filter-values', handleIpc(async (event, { caseId, dataType, field }) => {
        const pivotService = container.get<PivotTableService>(TYPES.PivotTableService);
        const data = await pivotService.getDistinctValues(caseId, dataType, field);
        return { success: true, data };
    }));
}
