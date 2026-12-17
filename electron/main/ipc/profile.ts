import { registerProfileEngineHandlers } from './profileHandlers/profileEngineHandlers';
import { registerProfileIntelligenceHandlers } from './profileHandlers/profileIntelligenceHandlers';
import { registerProfileRecordHandlers } from './profileHandlers/profileRecordHandlers';

export function registerProfileHandlers(): void {
    registerProfileEngineHandlers();
    registerProfileRecordHandlers();
    registerProfileIntelligenceHandlers();
}
