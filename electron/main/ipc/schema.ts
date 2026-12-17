/**
 * @file schema.ts
 * @description 数据库模式管理 IPC 处理器，处理模式的获取、同步、创建、更新和删除请求。
 */

import { ipcMain } from 'electron';
import SchemaEngine from '../services/SchemaEngine';
import * as logger from '../utils/logger';
import { getCaseKnex } from '../database/knex';

import { container } from '../di/container';
import { TYPES } from '../di/types';

let schemaEngine: SchemaEngine;

function registerSchemaHandler(channel: string, handler: (...args: any[]) => Promise<any>): void {
    ipcMain.handle(channel, async (_event, ...args) => {
        try {
            return await handler(...args);
        } catch (error: any) {
            logger.error(`IPC ${channel} failed: ${error.message}`);
            throw error;
        }
    });
}

export function setupSchemaHandlers(): void {
    schemaEngine = container.get<SchemaEngine>(TYPES.SchemaEngine);

    schemaEngine.init().catch(err => {
        logger.error(`Failed to initialize SchemaEngine: ${err.message}`);
    });

    registerSchemaHandler('schema:get-all', async () => schemaEngine.getSchemas());
    registerSchemaHandler('schema:get-by-name', async (name: string) => schemaEngine.getSchemaByName(name));
    registerSchemaHandler('schema:sync', async () => schemaEngine.syncExistingTables());

    registerSchemaHandler('schema:sync-case', async (caseId: number | string, dbPath: string) => {
        const caseKnex = getCaseKnex(caseId, dbPath);
        return await schemaEngine.syncCaseTables(caseKnex, caseId);
    });

    registerSchemaHandler('schema:create', async (schemaDef: any) => schemaEngine.createSchema(schemaDef));
    registerSchemaHandler('schema:update', async (name: string, changes: any) => schemaEngine.updateSchema(name, changes));
    registerSchemaHandler('schema:delete', async (name: string, dropTable: boolean) => schemaEngine.deleteSchema(name, dropTable));
}
