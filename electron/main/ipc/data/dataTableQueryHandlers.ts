import { ipcMain } from 'electron';
import { getCaseDatabaseInfo } from '../../database/knex';
import { DataService } from '../../services/DataService';
import { handleIpc } from '../../utils/ipcHelper';

function assertSafeTableName(table: string): void {
    if (!/^[a-zA-Z0-9_]+$/.test(table)) {
        throw new Error('Invalid table name');
    }
}

export function registerDataTableQueryHandlers(): void {
    ipcMain.handle('get-case-data', handleIpc(async (event, options) => {
        const { caseId, dataType, page, pageSize, filters, globalSearch, orderBy, orderDir, locateId } = options;
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);

        const result = await DataService.queryData(caseKnex, {
            dataType,
            page,
            pageSize,
            filters,
            globalSearch,
            orderBy,
            orderDir,
            locateId
        });

        return { success: true, ...result };
    }));

    ipcMain.handle('data:get-bank-card-summaries', handleIpc(async (event, options) => {
        const { caseId, dataType, page, pageSize, filters, globalSearch, orderBy, orderDir } = options;
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);

        const result = await DataService.getBankCardSummaries(caseKnex, {
            dataType: dataType || 'bank',
            page,
            pageSize,
            filters,
            globalSearch,
            orderBy,
            orderDir
        });

        return { success: true, ...result };
    }));

    ipcMain.handle('data:get-distinct-values', handleIpc(async (event, { caseId, dataType, field }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        const result = await DataService.getDistinctValues(caseKnex, dataType, field);
        return { success: true, data: result };
    }));

    ipcMain.handle('data:get-row', handleIpc(async (event, { caseId, table, id }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        assertSafeTableName(table);

        const row = await caseKnex(table).where('id', id).first();
        return { success: true, data: row };
    }));
}
