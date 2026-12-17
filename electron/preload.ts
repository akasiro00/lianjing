/**
 * @file preload.ts
 * @description Electron 预加载脚本，通过 ContextBridge 安全地将 API 暴露给渲染进程
 * @author xq
 * @date 2025-01-16 13:30:00
 *
 * 通道和 API 定义已模块化至 preload/channels/ 目录，
 * 按领域组织（case/data/file/config/ai/schema/profile/analysis/misc）。
 */

import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';
import {
    buildAllowedChannels,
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
} from './preload/channels';
import { toCloneableIpcValue } from './preload/cloneBoundary';

// ---- 通道白名单（从各模块合并）----
const ALLOWED_CHANNELS = buildAllowedChannels();

// ---- 安全包装器 ----

function validateChannel(channel: string): boolean {
    if (!ALLOWED_CHANNELS[channel]) {
        console.error(`Blocked unauthorized IPC channel: ${channel}`);
        return false;
    }
    return true;
}

async function secureInvoke(channel: string, ...args: any[]): Promise<any> {
    if (!validateChannel(channel)) return Promise.reject(new Error(`Unauthorized channel: ${channel}`));
    return ipcRenderer.invoke(channel, ...args.map(toCloneableIpcValue));
}

function secureSend(channel: string, ...args: any[]): void {
    if (!validateChannel(channel)) return;
    ipcRenderer.send(channel, ...args.map(toCloneableIpcValue));
}

// IPC 订阅工具（传入各模块使用）
const ipc = {
    on: (channel: string, listener: (event: IpcRendererEvent, ...args: any[]) => void) => {
        if (!validateChannel(channel)) return;
        ipcRenderer.on(channel, listener);
    },
    removeListener: (channel: string, listener: (...args: any[]) => void) => {
        // 与 on 一致，只允许白名单通道（审查报告 L-7）
        if (!validateChannel(channel)) return;
        ipcRenderer.removeListener(channel, listener);
    },
    removeAllListeners: (channel: string) => {
        if (!validateChannel(channel)) return;
        ipcRenderer.removeAllListeners(channel);
    },
};

// ---- 构建并暴露 API ----

contextBridge.exposeInMainWorld('electronAPI', {
    // 各领域 API（从模块工厂生成）
    ...caseModule.createApi(secureInvoke),
    ...dataModule.createApi(secureInvoke, ipc),
    ...fileModule.createApi(secureInvoke, ipc),
    ...navigationModule.createApi(secureInvoke, secureSend, ipc),
    ...configModule.createApi(secureInvoke, ipc),
    ...aiModule.createApi(secureInvoke, secureSend, ipc),
    ...schemaModule.createApi(secureInvoke),
    ...profileModule.createApi(secureInvoke, ipc),
    ...analysisModule.createApi(secureInvoke, ipc),
    ...miscModule.createApi(secureInvoke),
    ...pivotModule.createApi(secureInvoke, ipc),

    // Utils
    removeAllListeners: (channel: string) => {
        if (!validateChannel(channel)) return;
        ipcRenderer.removeAllListeners(channel);
    }
});
