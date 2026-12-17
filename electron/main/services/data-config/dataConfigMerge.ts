import * as logger from '../../utils/logger';

/**
 * 智能合并策略
 * - 系统优先：结构 (类型、键、数据类型) - 以确保代码兼容性。
 * - 用户优先：显示 (标签、可见性、宽度、别名) - 以保留自定义设置。
 * - 新增：添加来自系统的新类型/字段。
 * - 保留：保留来自用户的自定义类型/字段。
 */
export function smartMergeDataConfig(userConfig: any, systemConfig: any): any {
    const merged = { ...userConfig };
    let changed = false;

    // 1. 迭代系统类型
    for (const typeKey of Object.keys(systemConfig)) {
        const sysType = systemConfig[typeKey];
        const userType = merged[typeKey];

        if (!userType) {
            // 新类型：添加它
            logger.info(`[DataConfig] New type detected: ${typeKey}`);
            merged[typeKey] = sysType;
            changed = true;
            continue;
        }

        // 现有类型：合并字段
        // 如果需要，更新类型本身的结构属性 (例如表名)
        if (userType.table !== sysType.table) {
            userType.table = sysType.table; // 系统在表映射上优先
            changed = true;
        }
        // 是否保留未映射列（存入 extra_data）属于结构属性，以系统为准
        if (sysType.allow_extra_data !== undefined && userType.allow_extra_data !== sysType.allow_extra_data) {
            userType.allow_extra_data = sysType.allow_extra_data;
            changed = true;
        }

        // 合并字段
        if (sysType.fields && Array.isArray(sysType.fields)) {
            if (!userType.fields) userType.fields = [];

            const userFieldMap = new Map(userType.fields.map((f: any) => [f.key, f]));

            for (const sysField of sysType.fields) {
                const userField = userFieldMap.get(sysField.key);

                if (!userField) {
                    // 新字段：添加它
                    logger.info(`[DataConfig] New field detected in ${typeKey}: ${sysField.key}`);
                    userType.fields.push(sysField);
                    changed = true;
                } else {
                    // 现有字段：更新结构属性，保留显示属性
                    // 结构：type, sensitive
                    const uField = userField as any;
                    if (uField.type !== sysField.type) {
                        uField.type = sysField.type;
                        changed = true;
                    }
                    // 清洗器同样属于结构属性（决定入库值），以系统为准
                    if (sysField.cleaner !== undefined && uField.cleaner !== sysField.cleaner) {
                        uField.cleaner = sysField.cleaner;
                        changed = true;
                    }
                    // 显示：label, visible, width - 保留用户的
                }
            }
        }

        // 合并实体提取规则 (通常系统优先，除非我们稍后支持用户规则)
        // 目前，假设系统规则更新会覆盖，除非我们构建 UI 编辑器
        // 如果我们要支持用户规则，我们需要更复杂的合并。
        // 当前决定：系统规则覆盖以确保应用逻辑修复。
        if (JSON.stringify(userType.entityExtraction) !== JSON.stringify(sysType.entityExtraction)) {
            userType.entityExtraction = sysType.entityExtraction;
            changed = true;
        }
    }

    if (changed) {
        logger.info('[DataConfig] Smart merge completed with changes.');
    } else {
        logger.info('[DataConfig] Smart merge completed. No changes needed.');
    }

    return merged;
}

/**
 * 获取系统原始配置 (用于比对系统字段)
 */