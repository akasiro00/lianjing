import { registerLogPathConfigHandlers } from './logPathHandlers';
import { registerMainDatabasePathConfigHandlers } from './mainDatabasePathHandlers';
import { registerStoragePathConfigHandlers } from './storagePathHandlers';

export function registerSystemPathConfigHandlers(): void {
    registerStoragePathConfigHandlers();
    registerMainDatabasePathConfigHandlers();
    registerLogPathConfigHandlers();
}
