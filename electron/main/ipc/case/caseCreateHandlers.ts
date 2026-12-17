import { ipcMain } from 'electron';
import path from 'path';
import { getCaseDatabaseInfo, getMainKnex } from '../../database/knex';
import * as logger from '../../utils/logger';
import { handleIpc } from '../../utils/ipcHelper';
import { validateIpc } from '../../utils/validationMiddleware';
import { CreateCaseSchema } from '../../../common/schemas';
import { ensureCasesDirectory, formatSqlDateTime, generateDailyCaseNumber } from './caseStorageUtils';

export function registerCaseCreateHandlers(): void {
    ipcMain.handle('create-case', handleIpc(validateIpc(CreateCaseSchema, async (event, caseData) => {
        const knex = getMainKnex();
        const casesDir = await ensureCasesDirectory(knex, 'IPC:create-case');

        let caseId: number | undefined;
        let caseNumber = '';
        let retryCount = 0;
        const maxRetries = 5;

        while (retryCount < maxRetries) {
            try {
                caseNumber = await generateDailyCaseNumber(knex, new Date(), retryCount);
                const caseStartTime = caseData.case_start_time || caseData.created_time || formatSqlDateTime();
                const createdTime = formatSqlDateTime();

                const [id] = await knex('cases').insert({
                    case_name: caseData.case_name,
                    case_status: caseData.case_status,
                    case_number: caseNumber,
                    created_time: createdTime,
                    case_start_time: caseStartTime,
                    password: caseData.password || undefined,
                    description: caseData.description || undefined,
                    db_path: ''
                });
                caseId = id;
                break;
            } catch (error: any) {
                if (error.message.includes('UNIQUE constraint failed: cases.case_number')) {
                    retryCount++;
                    logger.warn(`[IPC:create-case] Case number collision, retrying`, { caseNumber, retryCount });
                } else {
                    throw error;
                }
            }
        }

        if (!caseId) {
            throw new Error('Failed to generate unique case number after multiple retries');
        }

        const dbPath = path.join(casesDir, `${caseNumber}_id${caseId}.db`);
        await getCaseDatabaseInfo(caseId);

        await knex('cases')
            .where('id', caseId)
            .update({ db_path: dbPath });

        logger.info(`[IPC:create-case] Case created successfully`, { caseId, caseNumber, dbPath });

        return {
            id: caseId,
            case_number: caseNumber,
            db_path: dbPath
        };
    })));
}
