import path from 'node:path';

import { resolvePluginPaths } from '../plugin/pluginPaths';
import { AnalysisPluginV1PackageService } from './analysisPluginV1PackageService';

let packageService: AnalysisPluginV1PackageService | null = null;
let systemPluginIdsProvider: () => Iterable<string> = () => [];

export function configureAnalysisPluginV1SystemIds(provider: () => Iterable<string>): void {
    systemPluginIdsProvider = provider;
}

export function getAnalysisPluginV1PackageService(): AnalysisPluginV1PackageService {
    if (!packageService) {
        const legacyUserRoot = resolvePluginPaths().userPluginsPath;
        packageService = new AnalysisPluginV1PackageService({
            rootDir: path.join(path.dirname(legacyUserRoot), 'analysis-plugins-v1'),
            systemPluginIds: () => systemPluginIdsProvider(),
        });
    }
    return packageService;
}
