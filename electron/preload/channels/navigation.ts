/**
 * @file channels/navigation.ts
 * @description 页面导航 IPC 通道和 API 定义
 */

import type { SecureInvoke, SecureSend, IpcSubscription } from '../types';

export const channels = {
    'open-workbench': true,
    'go-to-main-page': true,
    'activate-tab': true,
} as const;

export function createApi(secureInvoke: SecureInvoke, secureSend: SecureSend, ipc: IpcSubscription) {
    return {
        navigation: {
            openWorkbench: (options: any) => secureSend('open-workbench', options),
            goToMainPage: () => secureInvoke('go-to-main-page'),
            onActivateTab: (callback: any) => {
                const subscription = (_event: any, data: any) => callback(data);
                ipc.on('activate-tab', subscription);
                return () => ipc.removeListener('activate-tab', subscription);
            },
            removeActivateTabListener: (callback: any) => {
                ipc.removeListener('activate-tab', callback);
            },
        },
    };
}
