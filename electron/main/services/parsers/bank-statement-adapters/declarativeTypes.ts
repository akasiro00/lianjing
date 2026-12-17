import type { DataImportColumnSplit } from '../../../../common/importColumnSplit';
import type { DataImportDebitCreditMappings } from '../../../../common/importDebitCreditMapping';

export type ImportAdapterSchemaVersion = 'import-adapter/v1' | 'import-adapter/v2';
export type ImportAdapterDefaultValue = string | number | boolean;

export interface HeaderMatchRule {
    expectedHeaders: string[];
    requiredHeaders?: string[];
    minMatches: number;
    scanRows?: number;
}

export interface DetectConfidenceRule {
    withContext: number;
    withoutContext: number;
}

export interface DeclarativeDetectRule {
    header: HeaderMatchRule;
    titleHints?: string[];
    contextHints?: string[];
    confidence: DetectConfidenceRule;
    reason: string;
}

export interface ContextRowsRule {
    includeRowsBeforeHeader?: boolean;
    includeContextRowsAfterHeader?: boolean;
}

export interface DataRowsRule {
    skipBlankRows?: boolean;
    skipRepeatedHeader?: boolean;
    skipContextRows?: boolean;
    stopAtFirstBlankAfterData?: boolean;
    footerStartHints?: string[];
}

export interface DeclarativeNormalizeRule {
    header: HeaderMatchRule;
    contextRows?: ContextRowsRule;
    dataRows?: DataRowsRule;
    warnings?: string[];
}

export interface DeclarativeBankStatementAdapterDefinition {
    detect: DeclarativeDetectRule;
    normalize: DeclarativeNormalizeRule;
}

export interface DeclarativeFieldTemplateDefinition {
    id: string;
    name: string;
    mappings: Record<string, string>;
    defaults?: Record<string, ImportAdapterDefaultValue>;
    columnSplits?: DataImportColumnSplit[];
    debitCreditMappings?: DataImportDebitCreditMappings;
}

export interface DeclarativeBankStatementAdapterPackage {
    schemaVersion: 'import-adapter/v1';
    packageVersion: string;
    id: string;
    name: string;
    dataType: 'bank';
    fileTypes: Array<'xlsx' | 'xls' | 'csv'>;
    targetApp?: {
        minVersion?: string;
        maxTestedVersion?: string;
    };
    derivedFrom?: {
        adapterId: string;
        packageVersion?: string;
    };
    adapter: DeclarativeBankStatementAdapterDefinition;
    templates: DeclarativeFieldTemplateDefinition[];
}

export type WorkbookDatasetRole = 'transaction' | 'lookup';
export type WorkbookDatasetExtractKind = 'table' | 'key_value';
export type WorkbookRelationNormalizer = 'text' | 'account_number' | 'card_number' | 'id_card';
export type WorkbookValueValidator = 'non_empty' | 'account_number' | 'card_number' | 'id_card' | 'phone';

export interface WorkbookDatasetDetectRule {
    header: HeaderMatchRule;
    sheetNameHints?: string[];
    confidence: DetectConfidenceRule;
    reason: string;
}

export interface WorkbookDatasetDefinition {
    id: string;
    role: WorkbookDatasetRole;
    required?: boolean;
    allowMultiple?: boolean;
    detect: WorkbookDatasetDetectRule;
    extract: {
        kind: WorkbookDatasetExtractKind;
        header: HeaderMatchRule;
        dataRows?: DataRowsRule;
    };
    fields: Record<string, string[]>;
}

export interface WorkbookDatasetFieldRef {
    dataset: string;
    field: string;
}

export interface WorkbookRelationDefinition {
    id: string;
    from: WorkbookDatasetFieldRef;
    to: WorkbookDatasetFieldRef;
    normalizer: WorkbookRelationNormalizer;
    cardinality: 'many_to_one';
}

export interface WorkbookEnrichmentSource extends WorkbookDatasetFieldRef {
    via?: string[];
    validator?: WorkbookValueValidator;
}

export interface WorkbookEnrichmentDefinition {
    targetField: string;
    required?: boolean;
    sources: WorkbookEnrichmentSource[];
}

export interface WorkbookBankStatementAdapterPackage {
    schemaVersion: 'import-adapter/v2';
    packageVersion: string;
    id: string;
    name: string;
    dataType: 'bank';
    fileTypes: Array<'xlsx' | 'xls' | 'csv'>;
    targetApp?: {
        minVersion?: string;
        maxTestedVersion?: string;
    };
    derivedFrom?: {
        adapterId: string;
        packageVersion?: string;
    };
    workbook: {
        transactionDataset: string;
        datasets: WorkbookDatasetDefinition[];
        relations?: WorkbookRelationDefinition[];
        enrichments?: WorkbookEnrichmentDefinition[];
    };
    templates: DeclarativeFieldTemplateDefinition[];
}

export type AnyDeclarativeBankStatementAdapterPackage =
    | DeclarativeBankStatementAdapterPackage
    | WorkbookBankStatementAdapterPackage;
