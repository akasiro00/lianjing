import { registerDataTypeConfigHandlers } from './dataTypeConfigHandlers';
import { registerFieldDisplayConfigHandlers } from './fieldDisplayConfigHandlers';
import { registerImportTemplateConfigHandlers } from './importTemplateConfigHandlers';
import { registerImportAdapterConfigHandlers } from './importAdapterConfigHandlers';
import { registerSensitiveFieldConfigHandlers } from './sensitiveFieldConfigHandlers';

export function registerDataConfigHandlers(storageRoot: string): void {
    registerDataTypeConfigHandlers();
    registerSensitiveFieldConfigHandlers();
    registerFieldDisplayConfigHandlers();
    registerImportTemplateConfigHandlers();
    registerImportAdapterConfigHandlers(storageRoot);
}
