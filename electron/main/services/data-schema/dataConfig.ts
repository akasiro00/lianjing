import { getContainer, getTypes } from '../../di/lazyContainer';
import dataConfigService from '../DataConfigService';
import type { DataConfigService } from '../DataConfigService';

export function getDataConfigService(): DataConfigService {
    try {
        return getContainer().get<DataConfigService>(getTypes().DataConfigService);
    } catch {
        return dataConfigService as DataConfigService;
    }
}

export async function getDataConfig(): Promise<any> {
    return getDataConfigService().getDataConfig();
}
