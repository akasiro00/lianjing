export const ANALYSIS_RESULT_RUNTIME_DEPENDENCIES = {
    vue: { globalName: 'Vue', requires: [] },
    'element-plus': { globalName: 'ElementPlus', requires: ['vue'] },
    '@element-plus/icons-vue': { globalName: 'ElementPlusIconsVue', requires: ['vue'] },
    echarts: { globalName: 'echarts', requires: [] },
} as const;

export type AnalysisResultRuntimeDependency = keyof typeof ANALYSIS_RESULT_RUNTIME_DEPENDENCIES;

const dependencyNames = Object.keys(ANALYSIS_RESULT_RUNTIME_DEPENDENCIES) as AnalysisResultRuntimeDependency[];

export function getAnalysisResultRuntimeGlobalName(dependency: string): string | undefined {
    return ANALYSIS_RESULT_RUNTIME_DEPENDENCIES[dependency as AnalysisResultRuntimeDependency]?.globalName;
}

export function orderAnalysisResultRuntimeDependencies(dependencies: Iterable<string>): string[] {
    const requested = new Set<AnalysisResultRuntimeDependency>();
    for (const dependency of dependencies) {
        if (!getAnalysisResultRuntimeGlobalName(dependency)) {
            throw new Error(`Result runtime dependency is unavailable: ${dependency}`);
        }
        requested.add(dependency as AnalysisResultRuntimeDependency);
    }

    const ordered = new Set<AnalysisResultRuntimeDependency>();
    const visit = (dependency: AnalysisResultRuntimeDependency) => {
        for (const required of ANALYSIS_RESULT_RUNTIME_DEPENDENCIES[dependency].requires) {
            visit(required as AnalysisResultRuntimeDependency);
        }
        ordered.add(dependency);
    };
    dependencyNames.forEach((dependency) => {
        if (requested.has(dependency)) visit(dependency);
    });
    return Array.from(ordered);
}
