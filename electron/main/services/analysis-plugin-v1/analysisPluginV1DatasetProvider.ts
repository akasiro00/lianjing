import type { AnalysisPluginOutputDefinition } from './analysisPluginExecution';

export type AnalysisPluginV1DatasetRow = Record<string, string | number | boolean | null>;

export interface AnalysisPluginV1DatasetProviderPage {
    rows: AnalysisPluginV1DatasetRow[];
    nextCursor: string | null;
}

export interface AnalysisPluginV1DatasetProvider {
    definition: AnalysisPluginOutputDefinition;
    getPage: (cursor: string | null, limit: number) => Promise<AnalysisPluginV1DatasetProviderPage>;
}
