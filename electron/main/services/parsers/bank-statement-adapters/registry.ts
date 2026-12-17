import { createDeclarativeBankStatementAdapter } from './declarativeAdapter';
import type {
    AnyDeclarativeBankStatementAdapterPackage,
    WorkbookBankStatementAdapterPackage,
} from './declarativeTypes';
import {
    detectWorkbookAdapterPackage,
    executeWorkbookAdapterPackage,
    type WorkbookAdapterExecutionResult,
} from './workbookPlan';
import type {
    BankStatementAdapter,
    BankStatementSheetSnapshot,
    NormalizedBankStatementSheet,
} from './types';

export type BankStatementAdapterSource = 'system' | 'user';

export interface UserBankStatementAdapterPackageRegistration {
    packageDefinition: AnyDeclarativeBankStatementAdapterPackage;
    recommendedTemplateId?: string;
}

export interface BankStatementAdapterRegistrationInfo {
    id: string;
    name: string;
    source: BankStatementAdapterSource;
    packageVersion?: string;
    recommendedTemplateId?: string;
    schemaVersion?: string;
}

interface BankStatementAdapterRegistration extends BankStatementAdapterRegistrationInfo {
    adapter?: BankStatementAdapter;
    packageDefinition?: AnyDeclarativeBankStatementAdapterPackage;
}

const SYSTEM_BANK_STATEMENT_ADAPTERS: BankStatementAdapterRegistration[] = [];

let userBankStatementAdapters: BankStatementAdapterRegistration[] = [];
const MAX_USER_BANK_STATEMENT_ADAPTERS = 64;
const MIN_AUTOMATIC_MATCH_CONFIDENCE = 65;
const MIN_AUTOMATIC_MATCH_LEAD = 5;

interface RankedAdapterCandidate<TMatch extends { confidence: number }> {
    registration: BankStatementAdapterRegistration;
    match: TMatch;
}

function selectUnambiguousCandidate<TMatch extends { confidence: number }>(
    candidates: RankedAdapterCandidate<TMatch>[],
): RankedAdapterCandidate<TMatch> | null {
    const ranked = [...candidates].sort((left, right) => (
        right.match.confidence - left.match.confidence
        || Number(right.registration.source === 'user') - Number(left.registration.source === 'user')
    ));
    const best = ranked[0];
    if (!best || best.match.confidence < MIN_AUTOMATIC_MATCH_CONFIDENCE) return null;

    const second = ranked[1];
    if (second && best.match.confidence - second.match.confidence < MIN_AUTOMATIC_MATCH_LEAD) {
        return null;
    }
    return best;
}

function getAllRegistrations(): BankStatementAdapterRegistration[] {
    return [...SYSTEM_BANK_STATEMENT_ADAPTERS, ...userBankStatementAdapters];
}

export function getBankStatementAdapters(): BankStatementAdapter[] {
    return getAllRegistrations()
        .map(item => item.adapter)
        .filter((adapter): adapter is BankStatementAdapter => Boolean(adapter));
}

export function getBankStatementAdapterRegistrations(): BankStatementAdapterRegistrationInfo[] {
    return getAllRegistrations().map(({
        adapter: _adapter,
        packageDefinition: _packageDefinition,
        ...item
    }) => ({ ...item }));
}

export function replaceUserBankStatementAdapterPackages(
    packages: UserBankStatementAdapterPackageRegistration[],
): void {
    if (packages.length > MAX_USER_BANK_STATEMENT_ADAPTERS) {
        throw new Error(`用户适配器数量不能超过 ${MAX_USER_BANK_STATEMENT_ADAPTERS}`);
    }
    const usedIds = new Set(SYSTEM_BANK_STATEMENT_ADAPTERS.map(item => item.id));
    const nextRegistrations: BankStatementAdapterRegistration[] = [];

    for (const item of packages) {
        const packageDefinition = item.packageDefinition;
        if (usedIds.has(packageDefinition.id)) {
            throw new Error(`适配器 ID 已存在: ${packageDefinition.id}`);
        }
        usedIds.add(packageDefinition.id);

        const adapter = packageDefinition.schemaVersion === 'import-adapter/v1'
            ? createDeclarativeBankStatementAdapter(packageDefinition, {
                recommendedTemplateId: item.recommendedTemplateId,
            })
            : undefined;
        nextRegistrations.push({
            id: packageDefinition.id,
            name: packageDefinition.name,
            source: 'user',
            packageVersion: packageDefinition.packageVersion,
            schemaVersion: packageDefinition.schemaVersion,
            recommendedTemplateId: item.recommendedTemplateId,
            adapter,
            packageDefinition,
        });
    }

    userBankStatementAdapters = nextRegistrations;
}

export function getDeclarativeBankStatementAdapterPackage(
    adapterId: string,
): AnyDeclarativeBankStatementAdapterPackage | null {
    const packageDefinition = getAllRegistrations()
        .find(item => item.id === adapterId)
        ?.packageDefinition;
    return packageDefinition ? structuredClone(packageDefinition) : null;
}

export function normalizeWithBestBankStatementAdapter(
    snapshot: BankStatementSheetSnapshot,
): NormalizedBankStatementSheet | null {
    const candidates = getAllRegistrations()
        .filter(item => Boolean(item.adapter))
        .map(item => ({ registration: item, match: item.adapter!.detect(snapshot) }))
        .filter(item => item.match.matched);

    const selected = selectUnambiguousCandidate(candidates);
    return selected?.registration.adapter?.normalize(snapshot) || null;
}

/**
 * 仅探测是否有 v2 适配器命中，不执行数据抽取。
 * 供导入前置探测使用：可传入截断快照（每 Sheet 前 N 行），命中判定只依赖表头行与上下文提示
 */
export function matchesAnyWorkbookBankStatementAdapter(
    snapshots: BankStatementSheetSnapshot[],
    preferredSheetName?: string,
): boolean {
    const candidates = getAllRegistrations()
        .filter(item => item.packageDefinition?.schemaVersion === 'import-adapter/v2')
        .map(item => ({
            registration: item,
            match: detectWorkbookAdapterPackage(
                item.packageDefinition as WorkbookBankStatementAdapterPackage,
                snapshots,
                preferredSheetName,
            ),
        }))
        .filter(item => item.match.matched);
    return Boolean(selectUnambiguousCandidate(candidates));
}

export function executeBestWorkbookBankStatementAdapter(
    snapshots: BankStatementSheetSnapshot[],
    preferredSheetName?: string,
): WorkbookAdapterExecutionResult | null {
    const candidates = getAllRegistrations()
        .filter(item => item.packageDefinition?.schemaVersion === 'import-adapter/v2')
        .map(item => ({
            registration: item,
            match: detectWorkbookAdapterPackage(
                item.packageDefinition as WorkbookBankStatementAdapterPackage,
                snapshots,
                preferredSheetName,
            ),
        }))
        .filter(item => item.match.matched);

    const selected = selectUnambiguousCandidate(candidates);
    if (!selected) return null;
    const result = executeWorkbookAdapterPackage(
        selected.registration.packageDefinition as WorkbookBankStatementAdapterPackage,
        snapshots,
        preferredSheetName,
    );
    return {
        ...result,
        recommendedTemplateId: selected.registration.recommendedTemplateId
            || result.recommendedTemplateId,
    };
}

export function executeWorkbookBankStatementAdapter(
    adapterId: string,
    snapshots: BankStatementSheetSnapshot[],
    preferredSheetName?: string,
): WorkbookAdapterExecutionResult | null {
    const registration = getAllRegistrations().find(item => (
        item.id === adapterId
        && item.packageDefinition?.schemaVersion === 'import-adapter/v2'
    ));
    if (!registration?.packageDefinition) return null;
    const result = executeWorkbookAdapterPackage(
        registration.packageDefinition as WorkbookBankStatementAdapterPackage,
        snapshots,
        preferredSheetName,
    );
    return {
        ...result,
        recommendedTemplateId: registration.recommendedTemplateId
            || result.recommendedTemplateId,
    };
}

export function isWorkbookBankStatementAdapter(adapterId: string | undefined): boolean {
    if (!adapterId) return false;
    return getAllRegistrations().some(item => (
        item.id === adapterId
        && item.packageDefinition?.schemaVersion === 'import-adapter/v2'
    ));
}

export function hasBankStatementAdapterRegistration(adapterId: string | undefined): boolean {
    if (!adapterId) return false;
    return getAllRegistrations().some(item => item.id === adapterId);
}

export function hasWorkbookBankStatementAdapters(): boolean {
    return getAllRegistrations().some(
        item => item.packageDefinition?.schemaVersion === 'import-adapter/v2',
    );
}

export type {
    BankStatementAdapter,
    BankStatementAdapterMatch,
    BankStatementRowSnapshot,
    BankStatementSheetSnapshot,
    NormalizedBankStatementSheet,
} from './types';
