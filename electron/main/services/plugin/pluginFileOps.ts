import fs from 'fs-extra';
import path from 'path';

export interface ImportPluginManifest {
    id: string;
    name?: string;
}

const PLUGIN_ID_PATTERN = /^(?=.{1,128}$)[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/;

export function assertSafePluginId(pluginId: string): string {
    const id = String(pluginId || '').trim();

    if (!PLUGIN_ID_PATTERN.test(id) || id.includes('..')) {
        throw new Error('非法插件 ID：仅允许字母、数字、点、下划线和短横线，且不能包含路径片段');
    }

    return id;
}

export function readImportManifest(sourcePath: string): ImportPluginManifest {
    const manifestPath = path.join(sourcePath, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
        throw new Error('导入失败：目录下缺少 manifest.json');
    }

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8').replace(/^\uFEFF/, ''));
    if (!manifest.id) {
        throw new Error('manifest.json 缺少 id 字段');
    }

    manifest.id = assertSafePluginId(manifest.id);
    return manifest;
}

export function copyPluginDirectory(from: string, to: string): void {
    if (!fs.existsSync(to)) {
        fs.mkdirSync(to, { recursive: true });
    }

    for (const file of fs.readdirSync(from)) {
        const src = path.join(from, file);
        const dest = path.join(to, file);
        const stat = fs.statSync(src);

        if (stat.isDirectory()) {
            copyPluginDirectory(src, dest);
        } else {
            fs.copyFileSync(src, dest);
        }
    }
}

export function isWithinUserPluginDirectory(pluginDir: string, userPluginsPath: string): boolean {
    const root = path.resolve(userPluginsPath);
    const target = path.resolve(pluginDir);
    const relativePath = path.relative(root, target);

    return relativePath === '' || (
        Boolean(relativePath)
        && !relativePath.startsWith('..')
        && !path.isAbsolute(relativePath)
    );
}

export function resolvePluginDirectory(userPluginsPath: string, pluginId: string): string {
    const safePluginId = assertSafePluginId(pluginId);
    const pluginDir = path.join(userPluginsPath, safePluginId);

    if (!isWithinUserPluginDirectory(pluginDir, userPluginsPath)) {
        throw new Error('安全警告：插件路径不在用户插件目录下');
    }

    return pluginDir;
}

export function removePluginDirectorySync(pluginDir: string): void {
    fs.removeSync(pluginDir);
}

export async function removePluginDirectory(pluginDir: string): Promise<void> {
    await fs.remove(pluginDir);
}
