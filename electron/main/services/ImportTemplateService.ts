import { injectable } from 'inversify';
import type {
    DataImportColumnSplit,
    DataImportDebitCreditMappings,
    ImportTemplateMappings,
    ImportTemplateRecord,
    ImportTemplateStorageRow,
    SaveImportTemplateRequest
} from '../../common/types';
import {
    ImportColumnSplitsSchema,
    ImportDebitCreditMappingsSchema,
} from '../../common/schemas';
import { getMainKnex } from '../database/knex';
import * as logger from '../utils/logger';

function normalizeMappings(value: unknown): ImportTemplateMappings {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return {};
    }

    const normalized: ImportTemplateMappings = {};
    Object.entries(value as Record<string, unknown>).forEach(([key, rawValue]) => {
        if (typeof rawValue === 'string') {
            normalized[key] = rawValue;
            return;
        }

        if (Array.isArray(rawValue)) {
            const values = rawValue.filter((item): item is string => typeof item === 'string');
            if (values.length > 0) {
                normalized[key] = values;
            }
        }
    });
    return normalized;
}

function deserializeMappings(mappings: ImportTemplateStorageRow['mappings']): ImportTemplateMappings {
    if (typeof mappings !== 'string') {
        return normalizeMappings(mappings);
    }

    try {
        return normalizeMappings(JSON.parse(mappings));
    } catch (error) {
        logger.warn('[ImportTemplate] Invalid mappings JSON, using empty mappings', error);
        return {};
    }
}

function serializeMappings(mappings: SaveImportTemplateRequest['mappings']): string {
    return typeof mappings === 'string' ? mappings : JSON.stringify(mappings);
}

function deserializeColumnSplits(
    columnSplits: ImportTemplateStorageRow['column_splits'],
): DataImportColumnSplit[] {
    if (!columnSplits) return [];
    try {
        const parsedValue = typeof columnSplits === 'string'
            ? JSON.parse(columnSplits)
            : columnSplits;
        const parsed = ImportColumnSplitsSchema.safeParse(parsedValue);
        if (parsed.success) return parsed.data;
    } catch (error) {
        logger.warn('[ImportTemplate] Invalid column splits JSON, using empty rules', error);
        return [];
    }
    logger.warn('[ImportTemplate] Invalid column split rules, using empty rules');
    return [];
}

function deserializeDefaults(defaults: ImportTemplateStorageRow['defaults']): Record<string, unknown> {
    if (!defaults) return {};
    if (typeof defaults !== 'string') return defaults;

    try {
        const parsed = JSON.parse(defaults);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
        logger.warn('[ImportTemplate] Invalid defaults JSON, using empty defaults', error);
        return {};
    }
}

function deserializeDebitCreditMappings(
    mappings: ImportTemplateStorageRow['debit_credit_mappings'],
): DataImportDebitCreditMappings {
    if (!mappings) return {};
    try {
        const parsedValue = typeof mappings === 'string' ? JSON.parse(mappings) : mappings;
        const parsed = ImportDebitCreditMappingsSchema.safeParse(parsedValue);
        if (parsed.success) return parsed.data;
    } catch (error) {
        logger.warn('[ImportTemplate] Invalid debit-credit mappings JSON, using empty mappings', error);
        return {};
    }
    logger.warn('[ImportTemplate] Invalid debit-credit mappings, using empty mappings');
    return {};
}

function buildProjectionValues(template: SaveImportTemplateRequest): Record<string, unknown> {
    const values: Record<string, unknown> = {
        name: template.name,
        data_type: template.dataType,
        mappings: serializeMappings(template.mappings),
    };

    if (template.defaults !== undefined) {
        values.defaults = typeof template.defaults === 'string'
            ? template.defaults
            : JSON.stringify(template.defaults);
    }
    if (template.columnSplits !== undefined) {
        values.column_splits = typeof template.columnSplits === 'string'
            ? template.columnSplits
            : JSON.stringify(template.columnSplits);
    }
    if (template.debitCreditMappings !== undefined) {
        values.debit_credit_mappings = typeof template.debitCreditMappings === 'string'
            ? template.debitCreditMappings
            : JSON.stringify(template.debitCreditMappings);
    }
    if (template.adapterId !== undefined) values.adapter_id = template.adapterId;
    if (template.adapterVersion !== undefined) values.adapter_version = template.adapterVersion;
    if (template.templateKey !== undefined) values.template_key = template.templateKey;
    if (template.source !== undefined) values.source = template.source;

    return values;
}

function isSystemTemplate(row: Pick<ImportTemplateStorageRow, 'is_system'> | null | undefined): boolean {
    return row?.is_system === true || row?.is_system === 1;
}

@injectable()
export default class ImportTemplateService {
    /**
     * 保存导入模板
     */
    async saveImportTemplate(template: SaveImportTemplateRequest): Promise<number> {
        try {
            const knex = getMainKnex();

            if (template.id !== undefined) {
                const existingById = await knex<ImportTemplateStorageRow>('import_validation_templates')
                    .where('id', template.id)
                    .first();

                if (!existingById) {
                    throw new Error('模板不存在，无法更新');
                }
                if (isSystemTemplate(existingById)) {
                    throw new Error('系统内置模板无法编辑');
                }

                const duplicate = await knex<ImportTemplateStorageRow>('import_validation_templates')
                    .where({
                        name: template.name,
                        data_type: template.dataType
                    })
                    .whereNot('id', template.id)
                    .first();

                if (duplicate) {
                    if (!template.overwrite) {
                        throw new Error('同类型下已存在同名模板');
                    }
                    if (isSystemTemplate(duplicate)) {
                        throw new Error('系统内置模板无法覆盖');
                    }

                    await knex<ImportTemplateStorageRow>('import_validation_templates')
                        .where('id', duplicate.id)
                        .delete();
                }

                await knex<ImportTemplateStorageRow>('import_validation_templates')
                    .where('id', template.id)
                    .update({
                        ...buildProjectionValues(template),
                        updated_at: knex.fn.now()
                    });

                return template.id;
            }

            const existing = await knex<ImportTemplateStorageRow>('import_validation_templates')
                .where({
                    name: template.name,
                    data_type: template.dataType
                })
                .first();

            let id: number;

            if (existing) {
                if (isSystemTemplate(existing)) {
                    throw new Error('系统内置模板无法覆盖');
                }
                if (!template.overwrite) {
                    throw new Error('同类型下已存在同名模板');
                }

                // Update
                await knex<ImportTemplateStorageRow>('import_validation_templates')
                    .where('id', existing.id)
                    .update({
                        ...buildProjectionValues(template),
                        updated_at: knex.fn.now()
                    });
                id = existing.id;
            } else {
                // Insert
                const ids = await knex<ImportTemplateStorageRow>('import_validation_templates')
                    .insert({
                        ...buildProjectionValues(template),
                        is_system: false
                    });
                id = ids[0];
            }
            return id;
        } catch (error) {
            logger.error('[ImportTemplate] Failed to save import template', error);
            throw error;
        }
    }

    /**
     * 获取导入模板
     */
    async getImportTemplates(dataType?: string): Promise<ImportTemplateRecord[]> {
        try {
            const knex = getMainKnex();
            let query = knex<ImportTemplateStorageRow>('import_validation_templates').select('*');

            if (dataType) {
                query = query.where('data_type', dataType);
            }

            const rows = await query;
            return rows.map((row): ImportTemplateRecord => ({
                ...row,
                mappings: deserializeMappings(row.mappings),
                defaults: deserializeDefaults(row.defaults),
                column_splits: deserializeColumnSplits(row.column_splits),
                debit_credit_mappings: deserializeDebitCreditMappings(row.debit_credit_mappings),
            }));
        } catch (error) {
            logger.error('[ImportTemplate] Failed to get import templates', error);
            return [];
        }
    }

    /**
     * 删除导入模板
     */
    async deleteImportTemplate(id: number): Promise<boolean> {
        try {
            const knex = getMainKnex();
            const existing = await knex<ImportTemplateStorageRow>('import_validation_templates').where('id', id).first();
            if (!existing) {
                return false;
            }
            if (isSystemTemplate(existing)) {
                throw new Error('系统内置模板无法删除');
            }

            await knex<ImportTemplateStorageRow>('import_validation_templates').where('id', id).delete();
            return true;
        } catch (error) {
            logger.error('[ImportTemplate] Failed to delete import template', error);
            throw error;
        }
    }
}
