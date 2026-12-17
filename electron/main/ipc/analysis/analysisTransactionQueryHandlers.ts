import { ipcMain } from 'electron';
import { getCaseDatabaseInfo } from '../../database/knex';
import { handleIpc } from '../../utils/ipcHelper';

export function registerAnalysisTransactionQueryHandlers(): void {
    ipcMain.handle('analysis:get-daily-transactions', handleIpc(async (event, { caseId, cardNumber, date }) => {
        const { knex } = await getCaseDatabaseInfo(caseId);

        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            throw new Error('Invalid date format');
        }

        const targetArray = Array.isArray(cardNumber) ? cardNumber : [cardNumber];

        const rows = await knex('bank_transactions')
            .whereIn('card_number', targetArray)
            .andWhereRaw("strftime('%Y-%m-%d', transaction_time) = ?", [date])
            .orderBy('transaction_time', 'asc');

        return { success: true, data: rows };
    }));
}
