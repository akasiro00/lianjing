/**
 * @file ai.ts
 * @description AI 相关 IPC 处理器，处理 AI 聊天和配置请求。
 */

import { ipcMain } from 'electron';
import { container } from '../di/container';
import { TYPES } from '../di/types';
import { AIService } from '../services/AIService';
import { getMainKnex } from '../database/knex';

export function registerAIHandlers(): void {
    // 从容器中解析服务
    const aiService = container.get<AIService>(TYPES.AIService);

    ipcMain.on('ai:chat-start', (event, messages) => {
        aiService.chatStream(messages, event);
    });

    ipcMain.handle('ai:get-config', async () => {
        await aiService.loadConfig();
        return aiService.config;
    });

    ipcMain.handle('ai:save-config', async (event, newConfig) => {
        const knex = getMainKnex();

        const updates = [
            { key: 'ai_base_url', value: newConfig.baseUrl },
            { key: 'ai_api_key', value: newConfig.apiKey },
            { key: 'ai_model', value: newConfig.model },
            { key: 'ai_temperature', value: String(newConfig.temperature) }
        ];

        for (const item of updates) {
            await knex('global_configs')
                .insert(item)
                .onConflict('key')
                .merge();
        }

        return true;
    });
}
