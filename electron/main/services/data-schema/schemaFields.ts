import { getMainKnex } from '../../database/knex';
import * as logger from '../../utils/logger';
import { getDataConfig } from './dataConfig';
import { assertSafeSqlIdentifier, isSafeSqlIdentifier } from './sqlIdentifier';

const BUILT_IN_FIELD_KEYS = ['id', 'row_hash', 'created_at', 'updated_at', 'extra_data'];

export async function getTableName(dataType: string): Promise<string> {
    assertSafeSqlIdentifier(dataType, '数据类型 key');
    const config = await getDataConfig();
    const typeConfig = config[dataType];
    return typeConfig ? assertSafeSqlIdentifier(typeConfig.table, `数据类型 ${dataType} 的表名`) : dataType;
}

export async function getSchemaFields(dataType: string): Promise<any[]> {
    const tableName = await getTableName(dataType);
    const persistedFields = await loadPersistedSchemaFields(tableName);
    if (persistedFields) {
        return persistedFields;
    }

    return getConfiguredSchemaFields(dataType);
}

export async function validateFields(dataType: string, requestedFields: string[]): Promise<string[]> {
    try {
        const validFields = await getSchemaFields(dataType);
        const validKeys = new Set(validFields.map(field => field.key));

        for (const key of BUILT_IN_FIELD_KEYS) {
            validKeys.add(key);
        }

        return requestedFields.filter(field => {
            if (validKeys.has(field)) {
                return true;
            }

            logger.warn(`[DataSchema] Ignored invalid field request: ${field} for type ${dataType}`);
            return false;
        });
    } catch (error: any) {
        logger.error('[DataSchema] Field validation failed', error);
        return [];
    }
}

async function loadPersistedSchemaFields(tableName: string): Promise<any[] | null> {
    try {
        const mainKnex = getMainKnex();
        let schema = await mainKnex('sys_schemas')
            .where('name', `case_${tableName}`)
            .first();

        if (!schema) {
            schema = await mainKnex('sys_schemas')
                .where('name', tableName)
                .first();
        }

        if (!schema?.fields) {
            return null;
        }

        const fields = typeof schema.fields === 'string'
            ? JSON.parse(schema.fields)
            : schema.fields;
        return fields || [];
    } catch (error: any) {
        logger.debug('[DataSchema] Persisted schema unavailable, falling back to data config', {
            tableName,
            error: error.message,
        });
        return null;
    }
}

async function getConfiguredSchemaFields(dataType: string): Promise<any[]> {
    try {
        const config = await getDataConfig();
        const typeConfig = config[dataType];
        if (!typeConfig?.fields) {
            return [];
        }

        return typeConfig.fields
            .filter((field: any) => isSafeSqlIdentifier(field?.key))
            .map((field: any) => ({
                name: field.key,
                key: field.key,
                label: field.label,
                type: field.type,
                required: field.required,
                sensitive: field.sensitive,
            }));
    } catch (error: any) {
        logger.error('[DataSchema] Error loading schema config', { error: error.message });
        return [];
    }
}
