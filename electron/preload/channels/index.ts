/**
 * @file channels/index.ts
 * @description 汇总所有领域通道和 API 工厂
 */

import * as caseModule from './case';
import * as dataModule from './data';
import * as fileModule from './file';
import * as navigationModule from './navigation';
import * as configModule from './config';
import * as aiModule from './ai';
import * as schemaModule from './schema';
import * as profileModule from './profile';
import * as analysisModule from './analysis';
import * as miscModule from './misc';
import * as pivotModule from './pivot';

/** 所有模块列表 */
export const modules = [
    caseModule,
    dataModule,
    fileModule,
    navigationModule,
    configModule,
    aiModule,
    schemaModule,
    profileModule,
    analysisModule,
    miscModule,
    pivotModule,
] as const;

/** 合并所有通道白名单 */
export function buildAllowedChannels(): Record<string, boolean> {
    const channels: Record<string, boolean> = {};
    for (const mod of modules) {
        Object.assign(channels, mod.channels);
    }
    return channels;
}

// 导出各模块的 createApi
export {
    caseModule,
    dataModule,
    fileModule,
    navigationModule,
    configModule,
    aiModule,
    schemaModule,
    profileModule,
    analysisModule,
    miscModule,
    pivotModule,
};
