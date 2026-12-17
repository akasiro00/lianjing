import { ref, inject, type Ref } from 'vue'
import type {
    DataImportColumnSplit,
    DataImportCustomValues,
    DataImportDebitCreditMappings,
    DataImportMapping,
    DataImportRow,
} from '../../../electron/common/types'
import type { DuplicateImportRow, ImportValidationFileError } from './importExecutionTypes'
import type {
    WorkbookCompletionSource,
    WorkbookSheetRole,
} from './workbookCompletion'

export interface Group {
    headers: string[];
    files: string[];
    sheetName: string;
    filePath: string;
    previewData: DataImportRow[];
    isFormStyle: boolean;
    formData: unknown;
    mapping: DataImportMapping;
    columnSplits: DataImportColumnSplit[];
    debitCreditMappings: DataImportDebitCreditMappings;
    customValues: DataImportCustomValues;
    templateDefaults?: DataImportCustomValues;
    completionValues?: DataImportCustomValues;
    completionSources?: Record<string, WorkbookCompletionSource>;
    sheetRole?: WorkbookSheetRole;
    adapterId?: string;
    dataType?: string;
    templateName: string | null;
    selectedTemplateId?: string;
    matchScore: number | undefined;
    status: 'matched' | 'pending' | 'error';
    fileSize?: number;
}

export function useImportState() {
    // 状态
    const groups = ref<Record<string, Group>>({})
    const activeGroupKey = ref<string | null>(null)
    const importing = ref(false)
    const currentCaseId = inject('currentCaseId', ref(1)) as Ref<number | string>

    // 进度状态
    const progress = ref({
        show: false,
        percentage: 0,
        message: '',
        imported: 0,
        duplicates: 0,
        total: 0
    })

    // 结果状态
    const duplicateRows = ref<DuplicateImportRow[]>([])
    const duplicateColumns = ref<string[]>([])
    const showDuplicateDialog = ref(false)
    const showResultDialog = ref(false)
    const importResultSummary = ref({ message: '', details: '', type: 'success' as 'success' | 'warning' | 'error' | 'info' })
    const importedDataTypes = ref(new Set<string>())

    // 错误处理状态
    const showErrorDialog = ref(false)
    const importErrors = ref<ImportValidationFileError[]>([])
    const retryLoading = ref(false)
    const rebuildingIndex = ref(false)

    return {
        groups,
        activeGroupKey,
        importing,
        currentCaseId,
        progress,
        duplicateRows,
        duplicateColumns,
        showDuplicateDialog,
        showResultDialog,
        importResultSummary,
        importedDataTypes,
        showErrorDialog,
        importErrors,
        retryLoading,
        rebuildingIndex
    }
}

export type ImportState = ReturnType<typeof useImportState>;
