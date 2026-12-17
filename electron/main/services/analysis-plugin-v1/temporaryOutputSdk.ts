import type {
    AnalysisPluginHostCallContext,
    AnalysisPluginOutputAppendRequest,
    AnalysisPluginOutputDefinition,
} from './analysisPluginExecution';

interface TemporaryDataset {
    definition: AnalysisPluginOutputDefinition;
    rows: Array<Record<string, string | number | boolean | null>>;
}

export interface TemporaryOutputSdk {
    createDataset: (
        definition: AnalysisPluginOutputDefinition,
        context: AnalysisPluginHostCallContext,
    ) => Promise<{ datasetId: string }>;
    appendPage: (
        request: AnalysisPluginOutputAppendRequest,
        context: AnalysisPluginHostCallContext,
    ) => Promise<{ appended: number }>;
    discard: () => Promise<void>;
    snapshot: () => Record<string, {
        definition: AnalysisPluginOutputDefinition;
        rows: Array<Record<string, string | number | boolean | null>>;
    }>;
}

function assertNotAborted(context: AnalysisPluginHostCallContext): void {
    if (context.signal.aborted) {
        throw context.signal.reason instanceof Error
            ? context.signal.reason
            : new Error('Temporary output cancelled');
    }
}

export function createTemporaryOutputSdk(executionId: string): TemporaryOutputSdk {
    const datasets = new Map<string, TemporaryDataset>();
    let discarded = false;

    return {
        createDataset: async (definition, context) => {
            assertNotAborted(context);
            if (discarded) throw new Error('Temporary output has been discarded');
            const datasetId = `temp:${executionId}:${definition.name}`;
            if (datasets.has(datasetId)) throw new Error(`Temporary dataset already exists: ${datasetId}`);
            datasets.set(datasetId, { definition, rows: [] });
            return { datasetId };
        },
        appendPage: async (request, context) => {
            assertNotAborted(context);
            if (discarded) throw new Error('Temporary output has been discarded');
            const dataset = datasets.get(request.datasetId);
            if (!dataset) throw new Error(`Temporary dataset not found: ${request.datasetId}`);
            dataset.rows.push(...request.rows);
            return { appended: request.rows.length };
        },
        discard: async () => {
            discarded = true;
            datasets.clear();
        },
        snapshot: () => Object.fromEntries(Array.from(datasets.entries()).map(([datasetId, dataset]) => [
            datasetId,
            {
                definition: dataset.definition,
                rows: dataset.rows.map(row => ({ ...row })),
            },
        ])),
    };
}
