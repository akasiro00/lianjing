/**
 * @file index.ts
 * @description 数据库初始化和访问入口，提供全局和案件数据库的获取方法。
 */

import { initMainKnex, ensureGlobalTables, getMainKnex, getCaseDatabaseInfo } from './knex';
import { Knex } from 'knex';
import * as logger from '../utils/logger';

export async function initDatabase(projectRoot: string): Promise<void> {
    // 1. 初始化 Knex 实例
    initMainKnex(projectRoot);

    // 2. 确保全局表存在
    await ensureGlobalTables();

    logger.info('Database initialized successfully');
}

export function getDb(): Knex {
    return getMainKnex();
}

export async function getCaseDatabase(caseId: number | string): Promise<Knex> {
    const { knex } = await getCaseDatabaseInfo(caseId);
    return knex;
}
