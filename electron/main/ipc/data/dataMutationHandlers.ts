import { registerDataClearHandlers } from './dataClearHandlers';
import { registerDataDeleteHandlers } from './dataDeleteHandlers';
import { registerDataIndexHandlers } from './dataIndexHandlers';

export function registerDataMutationHandlers(): void {
    registerDataDeleteHandlers();
    registerDataClearHandlers();
    registerDataIndexHandlers();
}
