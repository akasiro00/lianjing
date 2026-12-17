import { registerCaseCreateHandlers } from './caseCreateHandlers';
import { registerCaseUpdateHandlers } from './caseUpdateHandlers';
import { registerCaseDeleteHandlers } from './caseDeleteHandlers';

export function registerCaseMutationHandlers(projectRoot: string): void {
    registerCaseCreateHandlers();
    registerCaseUpdateHandlers();
    registerCaseDeleteHandlers(projectRoot);
}
