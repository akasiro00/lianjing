import type { AnalysisPluginExecutionBudget } from './analysisPluginExecution';

export const ANALYSIS_PLUGIN_V1_SYSTEM_BUDGET_LIMITS: AnalysisPluginExecutionBudget = {
    maxDurationMs: 300_000,
    maxQueries: 1_000,
    maxRowsRead: 1_000_000,
    maxResultRows: 100_000,
    maxMemoryMb: 512,
    maxTempStorageMb: 512,
};

export function constrainAnalysisPluginV1Budget(
    requested: AnalysisPluginExecutionBudget,
    limits: AnalysisPluginExecutionBudget = ANALYSIS_PLUGIN_V1_SYSTEM_BUDGET_LIMITS,
): AnalysisPluginExecutionBudget {
    return Object.fromEntries(Object.keys(limits).map((key) => [
        key,
        Math.min(requested[key as keyof AnalysisPluginExecutionBudget], limits[key as keyof AnalysisPluginExecutionBudget]),
    ])) as unknown as AnalysisPluginExecutionBudget;
}
