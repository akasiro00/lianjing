import type { Knex } from 'knex';

import type { AnalysisPluginV1PackageRunResult, AnalysisPluginV1Selection } from './analysisPluginV1PackageRunner';
import { runAnalysisPluginV1Package } from './analysisPluginV1PackageRunner';
import { systemAnalysisPluginV1Registry } from './systemAnalysisPluginV1Registry';
import { runSystemFundAnalysisReportQuery } from './systemFundAnalysisReportQuery';
import { runSystemFundFlowPairQuery } from './systemFundFlowPairQuery';
import { runSystemCommonTransactionFeatureQuery } from './systemCommonTransactionFeatureQuery';
import { runSystemLargeTransferDepositWithdrawQuery } from './systemLargeTransferDepositWithdrawQuery';
import { runSystemPersonalIncomeExpenseQuery } from './systemPersonalIncomeExpenseQuery';
import { runSystemTransactionTimelineQuery } from './systemTransactionTimelineQuery';
import { runSystemBankAggregateQuery } from './systemBankAggregateQuery';
import { runSystemBankPatternQuery } from './systemBankPatternQuery';
import { runSystemCashWithdrawalRelationQuery } from './systemCashWithdrawalRelationQuery';
import { runSystemTransactionTimeRelationQuery } from './systemTransactionTimeRelationQuery';
import { runSystemFinancialClueQuery } from './systemFinancialClueQuery';

export type SystemAnalysisV1RunResult = AnalysisPluginV1PackageRunResult;

export interface SystemAnalysisV1RunOptions {
    caseKnex: Knex;
    executionId: string;
    bankCards: string[];
    params?: Record<string, unknown>;
    signal?: AbortSignal;
    onProgress?: (progress: { percent: number; message?: string }) => void;
}

export interface RunSystemAnalysisPluginV1Options {
    caseKnex: Knex;
    executionId: string;
    pluginId: string;
    selection: AnalysisPluginV1Selection;
    params?: Record<string, unknown>;
    signal?: AbortSignal;
    onProgress?: (progress: { percent: number; message?: string }) => void;
}

export async function runSystemAnalysisPluginV1(
    options: RunSystemAnalysisPluginV1Options,
): Promise<AnalysisPluginV1PackageRunResult> {
    const systemPackage = await systemAnalysisPluginV1Registry.get(options.pluginId);
    if (!systemPackage) throw new Error(`Built-in v1 algorithm not found: ${options.pluginId}`);
    if (options.pluginId === 'transaction_timeline') {
        return runSystemTransactionTimelineQuery({
            caseKnex: options.caseKnex,
            executionId: options.executionId,
            packageDefinition: systemPackage.packageDefinition,
            resultArtifact: systemPackage.resultArtifact,
            selection: options.selection,
            params: options.params,
            signal: options.signal,
        });
    }
    if (options.pluginId === 'large_transfer_deposit_withdraw') {
        return runSystemLargeTransferDepositWithdrawQuery({
            caseKnex: options.caseKnex,
            executionId: options.executionId,
            packageDefinition: systemPackage.packageDefinition,
            resultArtifact: systemPackage.resultArtifact,
            selection: options.selection,
            params: options.params,
            signal: options.signal,
        });
    }
    if (options.pluginId === 'common_transaction_feature') {
        return runSystemCommonTransactionFeatureQuery({
            caseKnex: options.caseKnex,
            executionId: options.executionId,
            packageDefinition: systemPackage.packageDefinition,
            resultArtifact: systemPackage.resultArtifact,
            selection: options.selection,
            params: options.params,
            signal: options.signal,
        });
    }
    if (options.pluginId === 'personal_income_expense_pattern') {
        return runSystemPersonalIncomeExpenseQuery({
            caseKnex: options.caseKnex,
            executionId: options.executionId,
            packageDefinition: systemPackage.packageDefinition,
            resultArtifact: systemPackage.resultArtifact,
            selection: options.selection,
            params: options.params,
            signal: options.signal,
            onProgress: options.onProgress,
        });
    }
    if (options.pluginId === 'fund_analysis_report') {
        return runSystemFundAnalysisReportQuery({
            caseKnex: options.caseKnex,
            executionId: options.executionId,
            packageDefinition: systemPackage.packageDefinition,
            resultArtifact: systemPackage.resultArtifact,
            selection: options.selection,
            params: options.params,
            signal: options.signal,
            onProgress: options.onProgress,
        });
    }
    if (options.pluginId === 'short_time_income_expense' || options.pluginId === 'fund_trace') {
        return runSystemFundFlowPairQuery({
            caseKnex: options.caseKnex,
            executionId: options.executionId,
            pluginId: options.pluginId,
            packageDefinition: systemPackage.packageDefinition,
            resultArtifact: systemPackage.resultArtifact,
            selection: options.selection,
            params: options.params,
            signal: options.signal,
            onProgress: options.onProgress,
        });
    }
    if (options.pluginId === 'cash_withdrawal_relation') {
        return runSystemCashWithdrawalRelationQuery({
            caseKnex: options.caseKnex,
            executionId: options.executionId,
            packageDefinition: systemPackage.packageDefinition,
            resultArtifact: systemPackage.resultArtifact,
            selection: options.selection,
            params: options.params,
            signal: options.signal,
            onProgress: options.onProgress,
        });
    }
    if (options.pluginId === 'transaction_time_relation') {
        return runSystemTransactionTimeRelationQuery({
            caseKnex: options.caseKnex,
            executionId: options.executionId,
            packageDefinition: systemPackage.packageDefinition,
            resultArtifact: systemPackage.resultArtifact,
            selection: options.selection,
            params: options.params,
            signal: options.signal,
            onProgress: options.onProgress,
        });
    }
    if (options.pluginId === 'lending_interest_analysis' || options.pluginId === 'shareholder_dividend_analysis') {
        return runSystemFinancialClueQuery({
            caseKnex: options.caseKnex,
            executionId: options.executionId,
            pluginId: options.pluginId,
            packageDefinition: systemPackage.packageDefinition,
            resultArtifact: systemPackage.resultArtifact,
            selection: options.selection,
            params: options.params,
            signal: options.signal,
            onProgress: options.onProgress,
        });
    }
    if (options.pluginId === 'pending_statement'
        || options.pluginId === 'fund_transaction_network'
        || options.pluginId === 'same_counter_transaction') {
        return runSystemBankAggregateQuery({
            caseKnex: options.caseKnex,
            executionId: options.executionId,
            pluginId: options.pluginId,
            packageDefinition: systemPackage.packageDefinition,
            resultArtifact: systemPackage.resultArtifact,
            selection: options.selection,
            params: options.params,
            signal: options.signal,
            onProgress: options.onProgress,
        });
    }
    if (options.pluginId === 'account_appear_disappear'
        || options.pluginId === 'multi_person_fund_collision'
        || options.pluginId === 'com.sjfx.system.fast-pass'
        || options.pluginId === 'com.sjfx.system.large-amount'
        || options.pluginId === 'mutual_transaction') {
        return runSystemBankPatternQuery({
            caseKnex: options.caseKnex,
            executionId: options.executionId,
            pluginId: options.pluginId,
            packageDefinition: systemPackage.packageDefinition,
            resultArtifact: systemPackage.resultArtifact,
            selection: options.selection,
            params: options.params,
            signal: options.signal,
            onProgress: options.onProgress,
        });
    }
    // 已知缺口：以下系统插件尚无原生 TS 实现，会降级到 QuickJS 参考实现（全量数据入沙箱内存）。
    // 大案件下会命中沙箱内存/行数预算而失败——这是当前的已知限制，不是静默行为；
    // 为其编写原生实现时从本路由表接入（参考同目录 systemBankAggregateQuery 等模板）。
    const QUICKJS_FALLBACK_SYSTEM_PLUGINS = new Set([
        'bank_card_income_expense_pattern',
        'com.sjfx.system.companion',
        'com.sjfx.system.coupling',
        'com.sjfx.system.holiday-travel',
        'com.sjfx.system.relationship-circle',
    ]);
    if (QUICKJS_FALLBACK_SYSTEM_PLUGINS.has(options.pluginId)) {
        console.warn(`[SystemAnalysisV1] 插件 ${options.pluginId} 无原生实现，降级到 QuickJS 参考实现（大数据量下受沙箱预算限制）`);
        options.onProgress?.({ percent: 1, message: '该算法暂以兼容模式运行，大数据量案件可能受限' });
    }
    return runAnalysisPluginV1Package({
        caseKnex: options.caseKnex,
        executionId: options.executionId,
        packageDefinition: systemPackage.packageDefinition,
        resultArtifact: systemPackage.resultArtifact,
        selection: options.selection,
        params: options.params,
        signal: options.signal,
        onProgress: options.onProgress,
    });
}

export function runLargeTransferDepositWithdrawV1(
    options: SystemAnalysisV1RunOptions,
): Promise<AnalysisPluginV1PackageRunResult> {
    return runSystemAnalysisPluginV1({
        caseKnex: options.caseKnex,
        executionId: options.executionId,
        pluginId: 'large_transfer_deposit_withdraw',
        selection: { subjects: [], bankCards: options.bankCards },
        params: options.params,
        signal: options.signal,
        onProgress: options.onProgress,
    });
}
