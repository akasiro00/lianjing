/**
 * @file case.ts
 * @description Case management IPC handler registration entry.
 */

import { registerCaseMutationHandlers } from './case/caseMutationHandlers';
import { registerCasePackageHandlers } from './case/casePackageHandlers';
import { registerCaseQueryHandlers } from './case/caseQueryHandlers';

export function registerCaseHandlers(projectRoot: string): void {
    registerCaseQueryHandlers();
    registerCaseMutationHandlers(projectRoot);
    registerCasePackageHandlers(projectRoot);
}