/**
 * @file AIService.ts
 * @description AI 服务类，处理与 LLM 提供商（如 DeepSeek、Ollama 等）的交互
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { ipcMain, IpcMainEvent } from 'electron';
import https from 'https';
import http from 'http';
import { injectable } from 'inversify';
import * as logger from '../utils/logger';
import { getMainKnex } from '../database/knex';

interface AIConfig {
    baseUrl: string;
    apiKey: string;
    model: string;
    temperature: number;
}

/**
 * AIService - 处理与 LLM 提供商（DeepSeek、Ollama 等）的交互
 * 使用标准的 OpenAI Chat Completion API 格式。
 */
@injectable()
export class AIService {
    public config: AIConfig;

    constructor() {
        this.config = {
            baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
            apiKey: '',
            model: 'qwen-plus', // 默认为 Qwen Plus
            temperature: 0.7
        };
    }

    /**
     * 发送带有流式支持的聊天请求
     */
    async chatStream(messages: any[], event: IpcMainEvent): Promise<void> {
        // 1. 从数据库加载配置（每次请求都加载以确保最新）
        await this.loadConfig();

        if (!this.config.apiKey && !this.config.baseUrl.includes('localhost')) {
            event.sender.send('ai:error', '请先配置 API Key 或 使用本地模型');
            return;
        }

        const requestBody = JSON.stringify({
            model: this.config.model,
            messages: messages,
            temperature: this.config.temperature,
            stream: true,
            max_tokens: 2000 // 安全限制
        });

        const url = new URL(this.config.baseUrl + '/chat/completions');
        const options: https.RequestOptions = {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${this.config.apiKey}`
            }
        };

        const client = url.protocol === 'https:' ? https : http;

        logger.info(`[AI] Sending request`, { url: url.toString(), model: this.config.model });

        const req = client.request(url, options, (res) => {
            res.on('data', (chunk) => {
                const lines = chunk.toString().split('\n');
                for (const line of lines) {
                    if (line.trim() === '') continue;
                    if (line.trim() === 'data: [DONE]') {
                        event.sender.send('ai:stream-end');
                        continue;
                    }
                    if (line.startsWith('data: ')) {
                        try {
                            const data = JSON.parse(line.slice(6));
                            if (data.choices && data.choices[0].delta && data.choices[0].delta.content) {
                                event.sender.send('ai:stream', data.choices[0].delta.content);
                            }
                        } catch (e) {
                            // 验证数据解析
                        }
                    }
                }
            });

            res.on('end', () => {
                event.sender.send('ai:stream-end');
            });
        });

        req.on('error', (e) => {
            logger.error('[AI] Request Failed', { error: e });
            event.sender.send('ai:error', e.message);
        });

        req.write(requestBody);
        req.end();
    }

    async loadConfig(): Promise<void> {
        const knex = getMainKnex();

        try {
            const configs = await knex('global_configs').whereIn('key', ['ai_base_url', 'ai_api_key', 'ai_model', 'ai_temperature']);
            const configMap = configs.reduce((acc: any, cur: any) => ({ ...acc, [cur.key]: cur.value }), {});

            if (configMap.ai_base_url) this.config.baseUrl = configMap.ai_base_url;
            if (configMap.ai_api_key) this.config.apiKey = configMap.ai_api_key;
            if (configMap.ai_model) this.config.model = configMap.ai_model;
            if (configMap.ai_temperature) this.config.temperature = parseFloat(configMap.ai_temperature);
        } catch (e) {
            logger.warn('[AI] Failed to load config, using defaults', { error: e });
        }
    }
}
