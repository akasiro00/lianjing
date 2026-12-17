import type { Knex } from 'knex';

import {
    resolveAnalysisPluginV1Params,
    type AnalysisPluginV1Package,
} from '../../../common/analysisPluginV1';
import { executeAnalysisPluginV1, type AnalysisPluginExecutionResponse } from './analysisPluginExecution';
import { constrainAnalysisPluginV1Budget } from './analysisPluginV1Budgets';
import { createCaseDataSdk } from './caseDataSdk';
import type { AnalysisPluginV1DatasetProvider } from './analysisPluginV1DatasetProvider';
import type { CompiledAnalysisResultVue } from './resultVueCompiler';
import { createTemporaryOutputSdk } from './temporaryOutputSdk';
import { runDeclarativeAnalysisPluginV1Query } from './declarativeAnalysisQuery';

export interface AnalysisPluginV1Selection {
    subjects: Array<{
        id: string | number;
        type: 'person' | 'company' | 'bankCard' | 'other';
        name?: string;
        bankCards?: string[];
    }>;
    bankCards: string[];
}

export interface AnalysisPluginV1PackageRunOptions {
    caseKnex: Knex;
    executionId: string;
    packageDefinition: AnalysisPluginV1Package;
    resultArtifact: CompiledAnalysisResultVue;
    selection: AnalysisPluginV1Selection;
    params?: Record<string, unknown>;
    signal?: AbortSignal;
    onProgress?: (progress: { percent: number; message?: string }) => void;
}

export interface AnalysisPluginV1PackageRunResult extends AnalysisPluginExecutionResponse {
    temporaryDatasets: ReturnType<ReturnType<typeof createTemporaryOutputSdk>['snapshot']>;
    datasetProviders?: Record<string, AnalysisPluginV1DatasetProvider>;
    resultArtifact: CompiledAnalysisResultVue;
    cleanup: () => Promise<void>;
}

export function validateAnalysisPluginV1Selection(
    packageDefinition: AnalysisPluginV1Package,
    selection: AnalysisPluginV1Selection,
): void {
    const { scope } = packageDefinition.manifest;
    const selectionCount = selection.subjects.length + selection.bankCards.length;
    if (selectionCount < scope.minSelections || selectionCount > scope.maxSelections) {
        throw new Error(`Selected analysis object count must be between ${scope.minSelections} and ${scope.maxSelections}`);
    }
    selection.subjects.forEach((subject) => {
        if (!scope.subjectTypes.includes(subject.type)) {
            throw new Error(`Unsupported selected subject type: ${subject.type}`);
        }
    });
    if (selection.bankCards.length > 0 && !scope.subjectTypes.includes('bankCard')) {
        throw new Error('This algorithm does not allow bank-card selections');
    }
    if (!scope.allowGlobal && selectionCount === 0) throw new Error('At least one analysis object must be selected');
}

export async function runAnalysisPluginV1Package(
    options: AnalysisPluginV1PackageRunOptions,
): Promise<AnalysisPluginV1PackageRunResult> {
    const { packageDefinition } = options;
    validateAnalysisPluginV1Selection(packageDefinition, options.selection);
    const paramsResult = resolveAnalysisPluginV1Params(
        packageDefinition.manifest.params,
        options.params || {},
    );
    if (!paramsResult.success) {
        throw new Error(`Invalid analysis plugin parameters: ${paramsResult.errors.join('; ')}`);
    }
    if (packageDefinition.manifest.execution?.mode === 'declarative-query') {
        return runDeclarativeAnalysisPluginV1Query({
            caseKnex: options.caseKnex,
            executionId: options.executionId,
            packageDefinition,
            resultArtifact: options.resultArtifact,
            selection: options.selection,
            params: paramsResult.values,
            signal: options.signal,
            onProgress: options.onProgress,
        });
    }
    const algorithmSource = packageDefinition.files['algorithm.js'];
    if (!algorithmSource) throw new Error('sandbox-js execution requires algorithm.js');

    const temporaryOutput = createTemporaryOutputSdk(options.executionId);
    const execution = await executeAnalysisPluginV1(
        algorithmSource,
        { params: paramsResult.values, selection: options.selection },
        {
            capabilities: packageDefinition.manifest.capabilities.data,
            budget: constrainAnalysisPluginV1Budget(packageDefinition.manifest.budget),
            data: createCaseDataSdk({
                caseKnex: options.caseKnex,
                capabilities: packageDefinition.manifest.capabilities.data,
                selection: options.selection,
                allowGlobal: packageDefinition.manifest.scope.allowGlobal,
            }),
            output: temporaryOutput,
            progress: {
                report: async progress => options.onProgress?.(progress),
                isCancelled: async () => options.signal?.aborted === true,
            },
            signal: options.signal,
        },
    );

    return {
        ...execution,
        temporaryDatasets: temporaryOutput.snapshot(),
        resultArtifact: options.resultArtifact,
        cleanup: temporaryOutput.discard,
    };
}
