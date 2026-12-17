/**
 * @file channels/ai.ts
 * @description AI 相关 IPC 通道和 API 定义
 */

import type { SecureInvoke, SecureSend, IpcSubscription } from '../types';

export const channels = {
    'ai:save-template': true,
    'ai:get-template': true,
    'ai:get-config': true,
    'ai:save-config': true,
    'ai:chat-start': true,
    'ai:stream': true,
    'ai:stream-end': true,
    'ai:error': true,
} as const;

export function createApi(secureInvoke: SecureInvoke, secureSend: SecureSend, ipc: IpcSubscription) {
    return {
        ai: {
            saveTemplate: (data: any) => secureInvoke('ai:save-template', data),
            getTemplate: (sceneKey: any) => secureInvoke('ai:get-template', sceneKey),
            getConfig: () => secureInvoke('ai:get-config'),
            saveConfig: (config: any) => secureInvoke('ai:save-config', config),
            chat: (messages: any, onToken: any, onEnd: any, onError: any) => {
                secureSend('ai:chat-start', messages);

                const tokenListener = (_event: any, token: any) => onToken(token);
                const endListener = () => onEnd();
                const errorListener = (_event: any, err: any) => onError(err);

                ipc.on('ai:stream', tokenListener);
                ipc.on('ai:stream-end', endListener);
                ipc.on('ai:error', errorListener);

                return () => {
                    ipc.removeListener('ai:stream', tokenListener);
                    ipc.removeListener('ai:stream-end', endListener);
                    ipc.removeListener('ai:error', errorListener);
                };
            }
        },
    };
}
