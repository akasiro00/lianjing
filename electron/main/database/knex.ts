/**
 * @file knex.ts
 * @description 数据库模块统一导出入口。
 *
 * 内部拆分为三个子模块：
 * - connection.ts  — 连接管理（创建/获取/关闭）
 * - schema-global.ts — 全局表结构定义
 * - schema-case.ts   — 案件表结构定义
 *
 * 本文件保持原有导出签名不变，所有外部模块继续通过
 * `import { ... } from '../database/knex'` 引用。
 */

// ---- 连接管理 ----
export {
    initMainKnex,
    getMainKnex,
    getProjectRoot,
    getCaseKnex,
    closeCaseKnex,
    closeAllConnections,
    getCaseDatabaseInfo,
} from './connection';

// ---- Schema 定义 ----
export { ensureGlobalTables } from './schema-global';
export { ensureCaseTables } from './schema-case';
