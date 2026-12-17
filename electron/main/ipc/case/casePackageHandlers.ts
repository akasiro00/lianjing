import { registerCaseExportHandlers } from './caseExportHandlers';
import { registerCaseImportHandlers } from './caseImportHandlers';

export function registerCasePackageHandlers(projectRoot: string): void {
    registerCaseExportHandlers();
    registerCaseImportHandlers(projectRoot);
}
