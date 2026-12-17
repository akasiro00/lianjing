import type { IPlugin } from '../interfaces/IPluginManager';

export function processPluginResult(rawResult: any, plugin: IPlugin, duration: number): any {
    let finalData = rawResult;
    let pluginMeta = {};

    if (
        rawResult
        && typeof rawResult === 'object'
        && !Array.isArray(rawResult)
        && rawResult.success
        && Array.isArray(rawResult.data)
    ) {
        finalData = rawResult.data;
        if (rawResult.meta) {
            pluginMeta = rawResult.meta;
        }
    }

    return {
        success: true,
        data: finalData,
        meta: {
            pluginId: plugin.id,
            pluginName: plugin.name,
            duration,
            timestamp: new Date(),
            ...pluginMeta,
        },
    };
}

export function toPluginList(plugins: Iterable<IPlugin>): any[] {
    return Array.from(plugins).map(plugin => ({
        id: plugin.id,
        name: plugin.name,
        version: plugin.version,
        description: plugin.description,
        type: plugin.type,
        category: plugin.category,
        icon: plugin.icon,
        order: plugin.order,
        tags: plugin.tags || [],
        ui: plugin.ui || {},
        source: plugin._source,
        params: plugin.params,
        isExample: plugin.isExample,
        deletable: plugin._source === 'user' && !plugin.isExample,
    }));
}
