export interface BankStatementRowSnapshot {
    number: number;
    values: any[];
}

export interface BankStatementSheetSnapshot {
    filePath?: string;
    fileName?: string;
    sheetName?: string;
    rows: BankStatementRowSnapshot[];
}

export interface BankStatementAdapterMatch {
    matched: boolean;
    confidence: number;
    reason?: string;
}

export interface NormalizedBankStatementSheet {
    adapterId: string;
    adapterName: string;
    adapterPackageVersion?: string;
    recommendedTemplateId?: string;
    confidence: number;
    headerRowIndex: number;
    headers: string[];
    tableHeaders: Record<string, string>;
    contextRows: Record<string, string>[];
    dataRows: BankStatementRowSnapshot[];
    warnings: string[];
}

export interface BankStatementAdapter {
    id: string;
    name: string;
    detect(snapshot: BankStatementSheetSnapshot): BankStatementAdapterMatch;
    normalize(snapshot: BankStatementSheetSnapshot): NormalizedBankStatementSheet | null;
}
