/**
 * @file IPluginManager.ts
 * @description 插件管理器接口定义
 */

export interface IPlugin {
    id: string;
    name: string;
    version?: string;
    description?: string;
    type?: string;
    category?: string;
    icon?: string;
    order?: number;
    tags?: string[];
    ui?: Record<string, any>;
    params?: any[];
    _source?: string;
    _dir?: string;
    _entryPath?: string;
    registeredAt?: Date;
    isExample?: boolean;
    run: (context: any, params: any) => Promise<any>;
}

export interface IPluginManager {
    plugins: Map<string, IPlugin>;

    /**
     * 加载所有插件 (系统 + 用户)
     */
    loadAll(): void;

    /**
     * 注册插件对象
     */
    register(plugin: IPlugin, source?: string): boolean;

    /**
     * 获取所有插件列表
     */
    getAll(): any[];

    /**
     * 获取指定插件
     */
    get(id: string): IPlugin | undefined;

    /**
     * 执行插件
     */
    execute(pluginId: string, params: any, context: any): Promise<any>;

    /**
     * 中止正在执行的插件任务
     */
    abortExecution(executionId: string): boolean;

    /**
     * 导入用户插件
     */
    importPlugin(sourcePath: string): Promise<{ success: boolean, message: string }>;

    /**
     * 删除插件
     */
    deletePlugin(pluginId: string): Promise<{ success: boolean; message: string }>;
}
