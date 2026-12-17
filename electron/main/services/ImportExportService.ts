/**
 * @file ImportExportService.ts
 * @description 导入/导出服务，负责将系统配置 (文件 + 数据库数据) 打包为标准 ZIP 包，以及从包中恢复配置。
 * 包含数据完整性校验 (SHA-256) 和智能恢复策略。
 * @author xq
 * @date 2025-01-16 14:00:00
 */

import fs from 'fs-extra';
import path from 'path';
import AdmZip from 'adm-zip';
import crypto from 'crypto';
import { app, dialog } from 'electron';
import { getContainer, getTypes } from '../di/lazyContainer';
import type { ImportTemplateRecord } from '../../common/types';
import * as logger from '../utils/logger';
import { getMainKnex } from '../database/knex';
import { DataConfigService } from './DataConfigService';
import ImportTemplateService from './ImportTemplateService';
import {
    assertSafePackageManifest,
    extractZipSafely,
    normalizePackageEntryPath,
    resolvePackageEntryPath,
    type ConfigPackageManifest as Manifest,
    type ConfigPackageManifestFile as ManifestFile,
} from './config-package/configPackagePaths';
import { assertSafeDataConfigObject } from './data-schema/sqlIdentifier';
import { getActiveImportAdapterPackageService } from './import-adapters/importAdapterRuntime';

export interface ConfigOptions {
    dataConfig?: boolean;
    fieldConfig?: boolean;
    aiTemplates?: boolean;
    analyzerProfiles?: boolean;
    importTemplates?: boolean;
    importAdapters?: boolean;
}

interface TemplatesPackageData {
    ai_prompt_templates?: Array<{
        scene_key?: string;
        template?: string;
    }>;
    analyzer_profiles?: Array<{
        name?: string;
        configs?: string;
        description?: string;
    }>;
    import_templates?: ImportTemplateRecord[];
}

function isTemplateArray(value: unknown): value is unknown[] {
    return Array.isArray(value);
}

function isImportTemplateRecord(value: unknown): value is ImportTemplateRecord {
    if (!value || typeof value !== 'object') return false;
    const record = value as Partial<ImportTemplateRecord>;
    return typeof record.name === 'string'
        && typeof record.data_type === 'string'
        && record.mappings !== undefined;
}

import { injectable } from 'inversify';

@injectable()
export class ImportExportService {

    private static get TEMP_DIR() {
        return path.join(app.getPath('userData'), 'temp_export');
    }

    /**
     * 计算文件的 SHA-256 哈希值
     */
    /**
     * 计算文件的 SHA-256 哈希值
     */
    private static async calculateHash(filePath: string): Promise<string> {
        const fileBuffer = await fs.readFile(filePath);
        const hash = crypto.createHash('sha256');
        hash.update(fileBuffer);
        return hash.digest('hex');
    }

    /**
     * 导出配置包
     */
    static async exportConfig(options: ConfigOptions = {
        dataConfig: true,
        fieldConfig: true,
        aiTemplates: true,
        analyzerProfiles: true,
        importTemplates: true,
        importAdapters: true,
    }): Promise<{ success: boolean; message?: string }> {
        const tempDir = this.TEMP_DIR;

        try {
            // 1. 准备临时目录
            if (await fs.pathExists(tempDir)) {
                await fs.remove(tempDir);
            }
            await fs.ensureDir(tempDir);

            const manifestFiles: ManifestFile[] = [];

            // 2. 导出配置文件 (DataConfig.json, FieldConfig.json)
            const userFieldConfigPath = path.join(app.getPath('userData'), 'FieldConfig.json');
            // 使用 DataConfigService 获取正确的 DataConfig.json 路径 (开发/生产环境不同)
            const userDataConfigPath = getContainer().get<DataConfigService>(getTypes().DataConfigService).getActiveConfigPath();

            if (options.fieldConfig && await fs.pathExists(userFieldConfigPath)) {
                const dest = path.join(tempDir, 'FieldConfig.json');
                await fs.copy(userFieldConfigPath, dest);
                const hash = await this.calculateHash(dest);
                manifestFiles.push({ path: 'FieldConfig.json', hash });
            }

            if (options.dataConfig && await fs.pathExists(userDataConfigPath)) {
                const dest = path.join(tempDir, 'DataConfig.json');
                await fs.copy(userDataConfigPath, dest);
                const hash = await this.calculateHash(dest);
                manifestFiles.push({ path: 'DataConfig.json', hash });
            }

            // 3. 导出数据库模板 (AI 模板, 分析方案, 导入模板)
            // 只有当至少选择了一个数据库相关的选项时才查询
            if (options.aiTemplates || options.analyzerProfiles || options.importTemplates) {
                const knex = getMainKnex();
                const templatesData: TemplatesPackageData = {};

                if (options.aiTemplates) {
                    templatesData.ai_prompt_templates = await knex('ai_prompt_templates').select('*');
                }
                if (options.analyzerProfiles) {
                    templatesData.analyzer_profiles = await knex('analyzer_profiles').select('*');
                }
                if (options.importTemplates) {
                    templatesData.import_templates = await getContainer().get<ImportTemplateService>(getTypes().ImportTemplateService).getImportTemplates();
                }

                if (Object.keys(templatesData).length > 0) {
                    const templatesPath = path.join(tempDir, 'templates.json');
                    await fs.writeJson(templatesPath, templatesData, { spaces: 4 });
                    const tempHash = await this.calculateHash(templatesPath);
                    manifestFiles.push({ path: 'templates.json', hash: tempHash });
                }
            }

            // Import templates can reference user adapters, so exporting templates always
            // carries the corresponding adapter definitions as part of the same package.
            if (options.importAdapters || options.importTemplates) {
                const adapterDefinitions = getActiveImportAdapterPackageService()
                    .getUserPackageDefinitions();
                for (const definition of adapterDefinitions) {
                    const packagePath = `import-adapters/${definition.id}-${definition.packageVersion}.json`;
                    const adapterPath = resolvePackageEntryPath(tempDir, packagePath);
                    await fs.ensureDir(path.dirname(adapterPath));
                    await fs.writeJson(adapterPath, definition, { spaces: 4 });
                    manifestFiles.push({
                        path: packagePath,
                        hash: await this.calculateHash(adapterPath),
                    });
                }
            }

            // 5. 生成清单 (Manifest)
            const manifest: Manifest = {
                version: '1.1',
                createdAt: new Date().toISOString(),
                files: manifestFiles
            };
            await fs.writeJson(path.join(tempDir, 'manifest.json'), manifest, { spaces: 4 });

            // 6. 压缩打包
            const zip = new AdmZip();
            zip.addLocalFolder(tempDir);

            // 7. 保存对话框
            const result = await dialog.showSaveDialog({
                title: '导出配置包',
                defaultPath: `sjfx_config_${new Date().toISOString().slice(0, 10)}.zip`,
                filters: [{ name: 'Config Package', extensions: ['zip'] }]
            }) as any;

            if (!result.canceled && result.filePath) {
                try {
                    const buffer = zip.toBuffer();
                    await fs.writeFile(result.filePath, buffer);
                    return { success: true, message: result.filePath };
                } catch (writeError: any) {
                    if (writeError.code === 'EBUSY') {
                        throw new Error(`文件保存失败：目标文件被占用 (EBUSY)。请关闭 [${path.basename(result.filePath)}] 后重试。`);
                    }
                    throw writeError;
                }
            } else {
                return { success: false, message: 'Cancelled' };
            }

        } catch (error: any) {
            logger.error('Export Config Failed', error);
            throw error;
        } finally {
            // 清理
            await fs.remove(tempDir);
        }
    }

    /**
     * 检查配置包内容
     */
    static async inspectPackage(zipPath: string): Promise<{ success: boolean, manifest?: Manifest, contains?: ConfigOptions }> {
        const tempDir = path.join(app.getPath('userData'), 'temp_inspect_' + Date.now());

        try {
            if (!await fs.pathExists(zipPath)) {
                throw new Error('文件不存在');
            }

            const zip = new AdmZip(zipPath);
            // 只解压 manifest 和 templates.json 的一部分用于检查？
            // AdmZip 没有简单的部分解压而不读取整个 buffer。
            // 为了简单，解压所有或者直接读取 entry。

            const manifestEntry = zip.getEntry('manifest.json');
            if (!manifestEntry) {
                throw new Error('无效的配置包: 缺少 manifest.json');
            }

            const manifest: Manifest = assertSafePackageManifest(JSON.parse(manifestEntry.getData().toString('utf8')));

            const contains: ConfigOptions = {
                dataConfig: false,
                fieldConfig: false,
                aiTemplates: false,
                analyzerProfiles: false,
                importTemplates: false,
                importAdapters: false,
            };

            // 检查文件存在性
            for (const file of manifest.files) {
                const packagePath = normalizePackageEntryPath(file.path);
                if (packagePath === 'DataConfig.json') contains.dataConfig = true;
                if (packagePath === 'FieldConfig.json') contains.fieldConfig = true;
                if (packagePath.startsWith('import-adapters/') && packagePath.endsWith('.json')) {
                    contains.importAdapters = true;
                }
                if (packagePath === 'templates.json') {
                    // 读取 templates.json 看看里面有什么
                    const tplEntry = zip.getEntry(packagePath);
                    if (tplEntry) {
                        try {
                            const tplData = JSON.parse(tplEntry.getData().toString('utf8')) as TemplatesPackageData;
                            if (isTemplateArray(tplData.ai_prompt_templates) && tplData.ai_prompt_templates.length > 0) contains.aiTemplates = true;
                            if (isTemplateArray(tplData.analyzer_profiles) && tplData.analyzer_profiles.length > 0) contains.analyzerProfiles = true;
                            if (isTemplateArray(tplData.import_templates) && tplData.import_templates.length > 0) contains.importTemplates = true;
                        } catch (e) {
                            // ignore check
                        }
                    }
                }
            }

            return { success: true, manifest, contains };
        } catch (error) {
            logger.error('Inspect Package Failed', error);
            throw error;
        } finally {
            // AdmZip is memory based for reading, no temp dir needed unless extracting
        }
    }

    /**
     * 导入配置包
     * @param zipPath 如果提供则直接使用，否则打开对话框
     * @param options 导入选项，如果未提供则默认全部导入 (用于兼容)
     */
    static async importConfig(zipPath?: string, options?: ConfigOptions): Promise<{ success: boolean; message?: string }> {
        const tempDir = path.join(app.getPath('userData'), 'temp_import');

        try {
            // 1. 获取文件路径
            if (!zipPath) {
                const result = await dialog.showOpenDialog({
                    title: '导入配置包',
                    filters: [{ name: 'Config Package', extensions: ['zip'] }],
                    properties: ['openFile']
                }) as any;

                if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
                    return { success: false, message: 'Cancelled' };
                }
                zipPath = result.filePaths[0];
            }

            // 默认选项
            if (!options) {
                options = {
                    dataConfig: true,
                    fieldConfig: true,
                    aiTemplates: true,
                    analyzerProfiles: true,
                    importTemplates: true,
                    importAdapters: true,
                };
            }

            // 2. 解压
            if (await fs.pathExists(tempDir)) await fs.remove(tempDir);
            await fs.ensureDir(tempDir);

            const zip = new AdmZip(zipPath);
            await extractZipSafely(zip, tempDir);

            // 3. 验证完整性 (Manifest)
            const manifestPath = resolvePackageEntryPath(tempDir, 'manifest.json');
            if (!await fs.pathExists(manifestPath)) {
                throw new Error('无效的配置包: 缺少 manifest.json');
            }

            const manifest: Manifest = assertSafePackageManifest(await fs.readJson(manifestPath));

            // 检查哈希值
            for (const fileRecord of manifest.files) {
                const packagePath = normalizePackageEntryPath(fileRecord.path);
                const p = resolvePackageEntryPath(tempDir, packagePath);
                if (!await fs.pathExists(p)) {
                    throw new Error(`完整性校验失败: 文件丢失 ${packagePath}`);
                }
                const currentHash = await this.calculateHash(p);
                if (currentHash !== fileRecord.hash) {
                    throw new Error(`完整性校验失败: 文件被篡改 ${packagePath}`);
                }
            }

            const importedAdapterIds = new Set<string>();

            // 4. 处理导入
            // A. FieldConfig.json
            if (options.fieldConfig) {
                const fieldConfigSrc = resolvePackageEntryPath(tempDir, 'FieldConfig.json');
                if (await fs.pathExists(fieldConfigSrc)) {
                    const importedConfig = await fs.readJson(fieldConfigSrc);
                    // 验证和合并由 DataConfigService 处理
                    if (!importedConfig.iconMap || !importedConfig.fieldDict) {
                        throw new Error('FieldConfig.json 格式错误: 缺少关键字段');
                    }
                    await getContainer().get<any>(getTypes().FieldConfigService).saveFieldConfig(importedConfig);
                }
            }

            // B. DataConfig.json
            if (options.dataConfig) {
                const dataConfigSrc = resolvePackageEntryPath(tempDir, 'DataConfig.json');
                if (await fs.pathExists(dataConfigSrc)) {
                    assertSafeDataConfigObject(await fs.readJson(dataConfigSrc));
                    // 使用 DataConfigService 获取正确的目标路径
                    const target = getContainer().get<DataConfigService>(getTypes().DataConfigService).getActiveConfigPath();
                    await fs.copy(dataConfigSrc, target);
                    // 触发重载
                    await getContainer().get<DataConfigService>(getTypes().DataConfigService).reloadConfig();
                }
            }

            // Validate adapters against the DataConfig that was just restored.
            if (options.importAdapters) {
                const adapterFiles = manifest.files
                    .map(file => normalizePackageEntryPath(file.path))
                    .filter(packagePath => (
                        packagePath.startsWith('import-adapters/')
                        && packagePath.endsWith('.json')
                    ));
                if (adapterFiles.length > 128) {
                    throw new Error('配置包内导入适配器数量不能超过 128 个');
                }
                if (adapterFiles.length > 0) {
                    const definitions: unknown[] = [];
                    for (const packagePath of adapterFiles) {
                        const adapterPath = resolvePackageEntryPath(tempDir, packagePath);
                        const stats = await fs.stat(adapterPath);
                        if (stats.size > 1024 * 1024) {
                            throw new Error(`导入适配器文件不能超过 1MB：${packagePath}`);
                        }
                        definitions.push(await fs.readJson(adapterPath));
                    }
                    const importedIds = await getActiveImportAdapterPackageService()
                        .importPackageDefinitions(definitions);
                    importedIds.forEach(id => importedAdapterIds.add(id));
                }
            }

            // C. 模板 (数据库)
            const templatesSrc = resolvePackageEntryPath(tempDir, 'templates.json');
            if (await fs.pathExists(templatesSrc)) {
                const templatesData = await fs.readJson(templatesSrc) as TemplatesPackageData;
                const knex = getMainKnex();

                if (options.aiTemplates && isTemplateArray(templatesData.ai_prompt_templates)) {
                    for (const tpl of templatesData.ai_prompt_templates) {
                        const existing = await knex('ai_prompt_templates').where('scene_key', tpl.scene_key).first();
                        if (existing) {
                            await knex('ai_prompt_templates').where('id', existing.id).update({
                                template: tpl.template,
                                updated_at: knex.fn.now()
                            });
                        } else {
                            if (tpl.scene_key && tpl.template) {
                                await knex('ai_prompt_templates').insert({
                                    scene_key: tpl.scene_key,
                                    template: tpl.template
                                });
                            }
                        }
                    }
                }

                if (options.analyzerProfiles && isTemplateArray(templatesData.analyzer_profiles)) {
                    for (const prof of templatesData.analyzer_profiles) {
                        const existing = await knex('analyzer_profiles').where('name', prof.name).first();
                        if (existing) {
                            await knex('analyzer_profiles').where('id', existing.id).update({
                                configs: prof.configs,
                                description: prof.description,
                                updated_at: knex.fn.now()
                            });
                        } else {
                            if (prof.name && prof.configs) {
                                await knex('analyzer_profiles').insert({
                                    name: prof.name,
                                    configs: prof.configs,
                                    description: prof.description
                                });
                            }
                        }
                    }
                }

                // 导入：导入模板
                if (options.importTemplates && isTemplateArray(templatesData.import_templates)) {
                    const importTemplateService = getContainer().get<ImportTemplateService>(getTypes().ImportTemplateService);
                    for (const tpl of templatesData.import_templates) {
                        if (!isImportTemplateRecord(tpl)) continue;
                        if (tpl.adapter_id && importedAdapterIds.has(tpl.adapter_id)) continue;
                        // 重用 DataConfigService 逻辑 (处理插入/更新)
                        await importTemplateService.saveImportTemplate({
                            name: tpl.name,
                            dataType: tpl.data_type,
                            mappings: tpl.mappings,
                            defaults: tpl.defaults,
                            columnSplits: tpl.column_splits,
                            debitCreditMappings: tpl.debit_credit_mappings,
                            adapterId: tpl.adapter_id,
                            adapterVersion: tpl.adapter_version,
                            templateKey: tpl.template_key,
                            source: tpl.source,
                            overwrite: true
                        });
                    }
                }
            }

            return { success: true };

        } catch (error: any) {
            logger.error('Import Config Failed', error);
            throw error;
        } finally {
            await fs.remove(tempDir);
        }

    }
}

export default ImportExportService;
