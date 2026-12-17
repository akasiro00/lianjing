/**
 * @file ConfigurationManager.ts
 * @description 配置管理器，管理分析器配置、配置文件和持久化
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { AnalyzerConfigSchemas } from './schemas/AnalyzerConfigSchemas';
import { logger } from '@/utils/logger';

/**
 * Configuration Manager
 * 管理分析器配置、配置文件和持久化
 */
class ConfigurationManager {
    private activeConfigs: Map<string, any>;
    private schemas: typeof AnalyzerConfigSchemas;
    public initialized: boolean;

    constructor() {
        this.activeConfigs = new Map(); // 内存内配置缓存
        this.schemas = AnalyzerConfigSchemas;
        this.initialized = false;
    }

    /**
     * 初始化管理器 (加载默认值)
     */
    async init() {
        if (this.initialized) return;
        try {
            await this.loadFromStorage();
            this.initialized = true;
            logger.info('[ConfigurationManager] Initialized');
        } catch (error) {
            logger.error('[ConfigurationManager] Init failed:', error);
        }
    }

    /**
     * 获取分析器的配置
     * 将默认值与用户覆盖合并
     * @param {string} analyzerId 
     * @returns {Object} 配置对象
     */
    getConfig(analyzerId: string): any {
        const userConfig = this.activeConfigs.get(analyzerId) || {};
        const defaultConfig = this.getDefaultConfig(analyzerId);
        return { ...defaultConfig, ...userConfig };
    }

    /**
     * 从模式获取默认配置
     * @param {string} analyzerId 
     * @returns {Object} 默认配置
     */
    getDefaultConfig(analyzerId: string): any {
        const schema = this.schemas[analyzerId];
        if (!schema) {
            logger.warn(`[ConfigurationManager] Unknown analyzer: ${analyzerId}`);
            return {};
        }

        const config: any = {};
        schema.parameters.forEach(p => {
            config[p.id] = p.defaultValue;
        });
        return config;
    }

    /**
     * 保存分析器配置
     * @param {string} analyzerId 
     * @param {Object} config 
     */
    async saveConfig(analyzerId: string, config: any) {
        // 先验证
        const validation = this.validateConfig(analyzerId, config);
        if (!validation.valid) {
            throw new Error(`Configuration validation failed: ${validation.errors.join(', ')}`);
        }

        this.activeConfigs.set(analyzerId, config);

        // 暂时持久化到 "default_configs" 配置文件
        // 在实际应用中，我们可能会让用户选择保存到哪个配置文件
        await this.persistToProfile('default_configs', this.activeConfigs);
    }

    /**
     * 将当前状态持久化到数据库中的配置文件
     */
    async persistToProfile(profileName: string, configMap: Map<string, any>) {
        if (!window.electronAPI) return;

        const configs = Object.fromEntries(configMap);
        try {
            await window.electronAPI.config.saveProfile({
                name: profileName,
                configs: configs,
                description: 'Auto-saved default configuration'
            });
        } catch (error) {
            logger.error('[ConfigurationManager] Failed to persist profile:', error);
            throw error;
        }
    }

    /**
     * 从存储 (DB) 加载配置
     */
    async loadFromStorage() {
        if (!window.electronAPI) return;

        try {
            // @ts-ignore
            const profiles = await window.electronAPI.config.getProfiles();
            const defaultProfile = profiles.find((p: any) => p.name === 'default_configs');

            if (defaultProfile && defaultProfile.configs) {
                this.activeConfigs = new Map(Object.entries(defaultProfile.configs));
                logger.info('[ConfigurationManager] Loaded configs from storage');
            }
        } catch (error) {
            logger.error('[ConfigurationManager] Failed to load from storage:', error);
        }
    }

    /**
     * 根据模式验证配置
     */
    validateConfig(analyzerId: string, config: any): { valid: boolean; errors: string[] } {
        const schema = this.schemas[analyzerId];
        if (!schema) return { valid: false, errors: ['Unknown analyzer'] };

        const errors: string[] = [];
        for (const param of schema.parameters) {
            const value = config[param.id];

            if (param.required && (value === undefined || value === null || value === '')) {
                errors.push(`${param.label} is required`);
                continue;
            }

            if (value !== undefined && value !== null) {
                if (param.type === 'number' || param.type === 'range') {
                    const num = Number(value);
                    if (isNaN(num)) {
                        errors.push(`${param.label} must be a number`);
                    } else {
                        if (param.min !== undefined && num < param.min) errors.push(`${param.label} too small (min ${param.min})`);
                        if (param.max !== undefined && num > param.max) errors.push(`${param.label} too large (max ${param.max})`);
                    }
                }
            }
        }

        return { valid: errors.length === 0, errors };
    }
}

// 单例实例
export const configurationManager = new ConfigurationManager();
