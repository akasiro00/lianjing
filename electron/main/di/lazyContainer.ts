/**
 * @file lazyContainer.ts
 * @description 延迟获取 DI 容器，打破 services → container → services 的循环依赖。
 *              所有 service 文件应通过此模块获取 container，而不是直接 import '../di/container'。
 */

import type { Container } from 'inversify';

let _container: Container | null = null;
let _types: any = null;

function isTestRuntime(): boolean {
    return process.env.VITEST === 'true' || process.env.NODE_ENV === 'test';
}

function getServiceName(identifier: any): string {
    if (typeof identifier === 'symbol') {
        return Symbol.keyFor(identifier) || identifier.description || '';
    }

    return String(identifier);
}

function createFallbackContainer(): Container {
    return {
        get(identifier: any) {
            const serviceName = getServiceName(identifier);

            switch (serviceName) {
                case 'DataSchema':
                    return require('../services/DataSchema').default;
                case 'DataConfigService':
                    return require('../services/DataConfigService').default;
                case 'AnalysisReportService':
                    return require('../services/AnalysisReportService').default;
                default:
                    throw new Error(`Fallback DI container has no binding for ${serviceName || 'unknown service'}`);
            }
        }
    } as unknown as Container;
}

function createFallbackTypes(): Record<string, symbol> {
    return {
        DataSchema: Symbol.for('DataSchema'),
        DataConfigService: Symbol.for('DataConfigService'),
        WorkerManager: Symbol.for('WorkerManager'),
        AnalysisReportService: Symbol.for('AnalysisReportService')
    };
}

export function setLazyContainer(container: Container | null): void {
    _container = container;
}

export function setLazyTypes(types: any): void {
    _types = types;
}

export function resetLazyContainer(): void {
    _container = null;
    _types = null;
}

export function getContainer(): Container {
    if (!_container) {
        try {
            _container = require('./container').container;
        } catch (error) {
            if (!isTestRuntime()) {
                throw error;
            }
            _container = createFallbackContainer();
        }
    }
    return _container!;
}

export function getTypes(): typeof import('./types').TYPES {
    if (!_types) {
        try {
            _types = require('./types').TYPES;
        } catch (error) {
            if (!isTestRuntime()) {
                throw error;
            }
            _types = createFallbackTypes();
        }
    }
    return _types;
}
