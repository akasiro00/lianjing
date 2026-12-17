import { registerDataImportLogHandlers } from './dataImportLogHandlers';
import { registerDataProfileGraphHandlers } from './dataProfileGraphHandlers';
import { registerDataTableQueryHandlers } from './dataTableQueryHandlers';

export function registerDataQueryHandlers(): void {
    registerDataTableQueryHandlers();
    registerDataProfileGraphHandlers();
    registerDataImportLogHandlers();
}
