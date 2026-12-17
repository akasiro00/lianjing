const SQL_IDENTIFIER_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export function isSafeSqlIdentifier(value: unknown): value is string {
    return typeof value === 'string' && SQL_IDENTIFIER_PATTERN.test(value.trim());
}

export function assertSafeSqlIdentifier(value: unknown, context: string = 'SQL identifier'): string {
    const identifier = String(value ?? '').trim();
    if (!SQL_IDENTIFIER_PATTERN.test(identifier)) {
        throw new Error(`${context} 不是安全 SQL 标识符: ${String(value ?? '')}`);
    }
    return identifier;
}

export function quoteSqlIdentifier(value: unknown, context: string = 'SQL identifier'): string {
    return `"${assertSafeSqlIdentifier(value, context)}"`;
}

export function sqlStringLiteral(value: unknown): string {
    return `'${String(value ?? '').replace(/'/g, "''")}'`;
}

export function assertSafeDataTypeConfig(dataType: string, typeDef: any): void {
    assertSafeSqlIdentifier(dataType, '数据类型 key');

    if (!typeDef || typeof typeDef !== 'object') {
        throw new Error(`数据类型配置格式错误: ${dataType}`);
    }

    assertSafeSqlIdentifier(typeDef.table, `数据类型 ${dataType} 的表名`);

    if (!Array.isArray(typeDef.fields)) {
        return;
    }

    const seen = new Set<string>();
    for (const field of typeDef.fields) {
        const fieldKey = assertSafeSqlIdentifier(field?.key, `数据类型 ${dataType} 的字段 key`);
        if (seen.has(fieldKey)) {
            throw new Error(`Invalid Configuration: Duplicate field key '${fieldKey}' in type '${dataType}'`);
        }
        seen.add(fieldKey);
    }
}

export function assertSafeDataConfigObject(config: any): void {
    if (!config || typeof config !== 'object' || Array.isArray(config)) {
        throw new Error('数据配置格式错误');
    }

    for (const [dataType, typeDef] of Object.entries(config)) {
        if (['systemKeys', 'iconMap', 'fieldDict'].includes(dataType)) {
            continue;
        }

        if (!typeDef || typeof typeDef !== 'object' || !(typeDef as any).table) {
            continue;
        }

        assertSafeDataTypeConfig(dataType, typeDef);
    }
}
