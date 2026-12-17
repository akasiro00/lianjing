/**
 * @file channels/config.ts
 * @description 配置管理 IPC 通道和 API 定义
 */

import type { SecureInvoke, IpcSubscription } from '../types';
import type {
    DeriveImportAdapterRequest,
    ImportAdapterValidationRequest,
    ImportAdapterAiPromptRequest,
    SaveImportTemplateRequest,
} from '../../common/types';

export const channels = {
    'config:save-profile': true,
    'config:get-profiles': true,
    'config:get-storage-path': true,
    'config:set-storage-path': true,
    'config:get-log-path': true,
    'config:set-log-path': true,
    'config:get-main-db-path': true,
    'config:set-main-db-path': true,
    'config:get-log-content': true,
    'config:get-data-config': true,
    'config:import-data-type': true,
    'config:save-data-type': true,
    'config:delete-data-type': true,
    'config:get-sensitive-fields': true,
    'config:save-sensitive-fields': true,
    'config:export-logs': true,
    'config:get-field-config': true,
    'config:save-field-config': true,
    'config:reset-field-config': true,
    'config:export-package': true,
    'config:import-package': true,
    'config:select-import-package': true,
    'config:inspect-package': true,
    'config:get-import-templates': true,
    'config:save-import-template': true,
    'config:delete-import-template': true,
    'config:list-import-adapters': true,
    'config:validate-import-adapter': true,
    'config:install-import-adapter': true,
    'config:derive-import-adapter': true,
    'config:remove-import-adapter': true,
    'config:open-import-adapter-directory': true,
    'config:build-import-adapter-ai-prompt': true,
    'config:list-document-passwords': true,
    'config:create-document-password': true,
    'config:update-document-password': true,
    'config:delete-document-password': true,
    'config:changed': true,
} as const;

export function createApi(secureInvoke: SecureInvoke, ipc: IpcSubscription) {
    return {
        config: {
            saveProfile: (profile: any) => secureInvoke('config:save-profile', profile),
            getProfiles: () => secureInvoke('config:get-profiles'),
            getStoragePath: () => secureInvoke('config:get-storage-path'),
            setStoragePath: (path: any) => secureInvoke('config:set-storage-path', path),
            getLogPath: () => secureInvoke('config:get-log-path'),
            getMainDbPath: () => secureInvoke('config:get-main-db-path'),
            setMainDbPath: (path: any) => secureInvoke('config:set-main-db-path', path),
            setLogPath: (path: any) => secureInvoke('config:set-log-path', path),
            getLogContent: () => secureInvoke('config:get-log-content'),
            getDataConfig: () => secureInvoke('config:get-data-config'),
            importDataType: (sourceValue: any) => secureInvoke('config:import-data-type', sourceValue),
            saveDataType: (dataType: any) => secureInvoke('config:save-data-type', dataType),
            deleteDataType: (typeId: any) => secureInvoke('config:delete-data-type', typeId),
            getSensitiveFields: () => secureInvoke('config:get-sensitive-fields'),
            saveSensitiveFields: (fields: any) => secureInvoke('config:save-sensitive-fields', fields),
            exportLogs: (targetPath: any) => secureInvoke('config:export-logs', targetPath),
            getFieldConfig: () => secureInvoke('config:get-field-config'),
            saveFieldConfig: (config: any) => secureInvoke('config:save-field-config', config),
            resetFieldConfig: () => secureInvoke('config:reset-field-config'),
            exportConfigPackage: (options?: any) => secureInvoke('config:export-package', options),
            importConfigPackage: (path?: string, options?: any) => secureInvoke('config:import-package', path, options),
            selectImportPackage: () => secureInvoke('config:select-import-package'),
            inspectPackage: (path: string) => secureInvoke('config:inspect-package', path),
            getImportTemplates: (dataType?: string) => secureInvoke('config:get-import-templates', dataType),
            saveImportTemplate: (template: SaveImportTemplateRequest) => secureInvoke('config:save-import-template', template),
            deleteImportTemplate: (id: number) => secureInvoke('config:delete-import-template', id),
            listImportAdapters: () => secureInvoke('config:list-import-adapters'),
            validateImportAdapter: (request: ImportAdapterValidationRequest) => secureInvoke('config:validate-import-adapter', request),
            installImportAdapter: (request: ImportAdapterValidationRequest) => secureInvoke('config:install-import-adapter', request),
            deriveImportAdapter: (request: DeriveImportAdapterRequest) => secureInvoke('config:derive-import-adapter', request),
            removeImportAdapter: (adapterId: string) => secureInvoke('config:remove-import-adapter', { adapterId }),
            openImportAdapterDirectory: (kind: 'user' | 'reference') => secureInvoke('config:open-import-adapter-directory', { kind }),
            buildImportAdapterAiPrompt: (request: ImportAdapterAiPromptRequest) => secureInvoke('config:build-import-adapter-ai-prompt', request),
            listDocumentPasswords: () => secureInvoke('config:list-document-passwords'),
            createDocumentPassword: (payload: { name: string; password: string }) =>
                secureInvoke('config:create-document-password', payload),
            updateDocumentPassword: (payload: { id: number; name: string; password: string }) =>
                secureInvoke('config:update-document-password', payload),
            deleteDocumentPassword: (id: number) =>
                secureInvoke('config:delete-document-password', id),
            onConfigChanged: (callback: any) => {
                const subscription = (_event: any, data: any) => callback(data);
                ipc.on('config:changed', subscription);
                return () => ipc.removeListener('config:changed', subscription);
            },
        },
    };
}
