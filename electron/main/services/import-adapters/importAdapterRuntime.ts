import type { ImportAdapterPackageService } from '../ImportAdapterPackageService';

let activeService: ImportAdapterPackageService | null = null;

export function setActiveImportAdapterPackageService(
    service: ImportAdapterPackageService,
): void {
    activeService = service;
}

export function getActiveImportAdapterPackageService(): ImportAdapterPackageService {
    if (!activeService) {
        throw new Error('导入适配器服务尚未初始化');
    }
    return activeService;
}
