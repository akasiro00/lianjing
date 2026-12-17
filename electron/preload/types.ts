/**
 * @file channels/types.ts
 * @description Preload 模块共享类型定义
 */

import type { IpcRendererEvent } from 'electron';

/** 安全 invoke 包装器类型 */
export type SecureInvoke = (channel: string, ...args: any[]) => Promise<any>;

/** 安全 send 包装器类型 */
export type SecureSend = (channel: string, ...args: any[]) => void;

/** IPC 事件订阅工具 */
export interface IpcSubscription {
    on: (channel: string, listener: (event: IpcRendererEvent, ...args: any[]) => void) => void;
    removeListener: (channel: string, listener: (...args: any[]) => void) => void;
    removeAllListeners: (channel: string) => void;
}
