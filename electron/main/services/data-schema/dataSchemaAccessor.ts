import DataSchema from '../DataSchema';
import { getContainer, getTypes } from '../../di/lazyContainer';

export function createDataSchemaFallback(): DataSchema {
    const fallback = DataSchema as any;
    return typeof fallback === 'function' ? new fallback() : fallback;
}

export function getDataSchemaService(): DataSchema {
    try {
        return getContainer().get<DataSchema>(getTypes().DataSchema);
    } catch {
        return createDataSchemaFallback();
    }
}
