import fs from 'fs';
import path from 'path';
import type { Knex } from 'knex';
import type {
    DeriveImportAdapterRequest,
    ImportAdapterPackageInfo,
    ImportAdapterValidationReport,
    InstallImportAdapterResult,
} from '../../common/types';
import * as logger from '../utils/logger';
import { DataConfigService } from './DataConfigService';
import { DataImporter } from './DataImporter';
import ImportTemplateService from './ImportTemplateService';
import { DataMapper } from './processors/DataMapper';
import { parseDeclarativeBankStatementAdapterPackage } from './parsers/bank-statement-adapters/declarativeSchema';
import type {
    AnyDeclarativeBankStatementAdapterPackage,
    DeclarativeBankStatementAdapterPackage,
    DeclarativeFieldTemplateDefinition,
} from './parsers/bank-statement-adapters/declarativeTypes';
import {
    buildImportMapping,
    compareSemanticVersions,
    getUncoveredReachableStandardFields,
    getUnknownTemplateFieldKeys,
} from './parsers/bank-statement-adapters/packageValidationUtils';
import {
    getDeclarativeBankStatementAdapterPackage,
    getBankStatementAdapterRegistrations,
    replaceUserBankStatementAdapterPackages,
} from './parsers/bank-statement-adapters/registry';
import { buildDerivedImportAdapterPackage } from './parsers/bank-statement-adapters/derivedPackageBuilder';
import {
    getAdapterSampleFileType,
    buildSanitizedAdapterSampleSummary,
    readBankStatementSampleSnapshots,
} from './parsers/bank-statement-adapters/sampleReader';
import type { NormalizedBankStatementSheet } from './parsers/bank-statement-adapters/types';
import { executeWorkbookAdapterPackage } from './parsers/bank-statement-adapters/workbookPlan';

const MAX_PACKAGE_BYTES = 1024 * 1024;
const INDEX_VERSION = 1;

interface InstalledAdapterEntry {
    id: string;
    fileName: string;
    templateDbIds: number[];
    recommendedTemplateId?: string;
    installedAt: string;
}

interface InstalledAdapterIndex {
    version: 1;
    adapters: InstalledAdapterEntry[];
}

interface PreparedValidation {
    packageDefinition?: AnyDeclarativeBankStatementAdapterPackage;
    selectedTemplate?: DeclarativeFieldTemplateDefinition;
    report: ImportAdapterValidationReport;
}

function emptyReport(errors: string[] = []): ImportAdapterValidationReport {
    return {
        valid: false,
        errors,
        warnings: [],
        headers: [],
        contextRows: [],
        previewRows: [],
        rowCount: 0,
        mappedFields: [],
        importedCount: 0,
        duplicateCount: 0,
        skippedCount: 0,
        validationErrors: [],
        rolledBack: true,
    };
}

function packageInfo(
    packageDefinition: AnyDeclarativeBankStatementAdapterPackage,
    overrides: Partial<ImportAdapterPackageInfo> = {},
): ImportAdapterPackageInfo {
    return {
        id: packageDefinition.id,
        name: packageDefinition.name,
        packageVersion: packageDefinition.packageVersion,
        schemaVersion: packageDefinition.schemaVersion,
        dataType: 'bank',
        source: 'user',
        fileTypes: [...packageDefinition.fileTypes],
        templateKey: packageDefinition.templates[0]?.id,
        templateName: packageDefinition.templates[0]?.name,
        derivedFrom: packageDefinition.derivedFrom,
        ...overrides,
    };
}

function toValidationErrorMessages(report: ImportAdapterValidationReport): string[] {
    return report.validationErrors.slice(0, 10).map((item, index) => (
        `第 ${index + 1} 条候选流水：${item.reason}`
    ));
}

function buildV1AiSkeleton(fileType: string): Record<string, unknown> {
    const header = {
        scanRows: 50,
        expectedHeaders: ['交易时间', '交易金额', '流水号', '摘要', '账户余额'],
        requiredHeaders: ['交易时间', '交易金额'],
        minMatches: 2,
    };
    return {
        schemaVersion: 'import-adapter/v1',
        packageVersion: '1.0.0',
        id: 'bank_name_statement',
        name: '某银行流水适配器',
        dataType: 'bank',
        fileTypes: [fileType],
        adapter: {
            detect: {
                header,
                titleHints: [],
                contextHints: [],
                confidence: { withContext: 90, withoutContext: 72 },
                reason: '识别到该银行流水结构',
            },
            normalize: {
                header,
                contextRows: {
                    includeRowsBeforeHeader: true,
                    includeContextRowsAfterHeader: false,
                },
                dataRows: {
                    skipBlankRows: true,
                    skipRepeatedHeader: true,
                    skipContextRows: true,
                    stopAtFirstBlankAfterData: true,
                    footerStartHints: ['机构名称', '制表人', '日期', '操作员'],
                },
            },
        },
        templates: [{
            id: 'bank_name_template',
            name: '某银行流水模板',
            mappings: {
                户名: 'account_name',
                '账号/卡号': 'account',
                账号: 'account',
                卡号: 'card_number',
                交易时间: 'transaction_time',
                交易金额: 'amount',
                账户余额: 'balance',
            },
            columnSplits: [],
            debitCreditMappings: {},
        }],
    };
}

function buildV2AiSkeleton(fileType: string): Record<string, unknown> {
    const transactionHeader = {
        scanRows: 50,
        expectedHeaders: ['交易时间', '账号', '交易金额'],
        requiredHeaders: ['交易时间', '交易金额'],
        minMatches: 3,
    };
    const lookupHeader = {
        scanRows: 50,
        expectedHeaders: ['账号', '卡号', '户名'],
        requiredHeaders: ['账号'],
        minMatches: 2,
    };
    return {
        schemaVersion: 'import-adapter/v2',
        packageVersion: '1.0.0',
        id: 'bank_name_workbook_statement',
        name: '某银行工作簿流水适配器',
        dataType: 'bank',
        fileTypes: [fileType],
        workbook: {
            transactionDataset: 'transactions',
            datasets: [
                {
                    id: 'account_lookup',
                    role: 'lookup',
                    detect: {
                        header: lookupHeader,
                        sheetNameHints: [],
                        confidence: { withContext: 90, withoutContext: 80 },
                        reason: '识别到账户关系数据集',
                    },
                    extract: { kind: 'table', header: lookupHeader },
                    fields: {
                        account: ['账号'],
                        card_number: ['卡号'],
                        account_name: ['户名'],
                        phone: ['联系电话', '手机号码'],
                    },
                },
                {
                    id: 'transactions',
                    role: 'transaction',
                    detect: {
                        header: transactionHeader,
                        sheetNameHints: [],
                        confidence: { withContext: 90, withoutContext: 80 },
                        reason: '识别到交易数据集',
                    },
                    extract: { kind: 'table', header: transactionHeader },
                    fields: {
                        transaction_time: ['交易时间'],
                        account: ['账号'],
                        amount: ['交易金额'],
                    },
                },
            ],
            relations: [{
                id: 'transaction_to_account',
                from: { dataset: 'transactions', field: 'account' },
                to: { dataset: 'account_lookup', field: 'account' },
                normalizer: 'account_number',
                cardinality: 'many_to_one',
            }],
            enrichments: [
                {
                    targetField: 'card_number',
                    required: true,
                    sources: [{
                        dataset: 'account_lookup',
                        field: 'card_number',
                        via: ['transaction_to_account'],
                        validator: 'card_number',
                    }],
                },
                {
                    targetField: 'phone',
                    sources: [{
                        dataset: 'account_lookup',
                        field: 'phone',
                        via: ['transaction_to_account'],
                        validator: 'phone',
                    }],
                },
            ],
        },
        templates: [{
            id: 'bank_name_workbook_template',
            name: '某银行工作簿流水模板',
            mappings: {
                transaction_time: 'transaction_time',
                account: 'account',
                card_number: 'card_number',
                amount: 'amount',
            },
            columnSplits: [],
            debitCreditMappings: {},
        }],
    };
}

export class ImportAdapterPackageService {
    private readonly adapterDirectory: string;
    private readonly indexPath: string;
    private installedIndex: InstalledAdapterIndex = { version: INDEX_VERSION, adapters: [] };
    private readonly installedPackages = new Map<string, AnyDeclarativeBankStatementAdapterPackage>();

    constructor(
        storageRoot: string,
        private readonly importTemplateService: ImportTemplateService,
        private readonly dataConfigService: DataConfigService,
        private readonly appVersion: string,
    ) {
        this.adapterDirectory = path.join(storageRoot, 'import-adapters');
        this.indexPath = path.join(this.adapterDirectory, 'index.json');
        this.loadInstalledPackages();
    }

    listPackages(): ImportAdapterPackageInfo[] {
        const systemPackages = getBankStatementAdapterRegistrations()
            .filter(item => item.source === 'system')
            .map((item): ImportAdapterPackageInfo => ({
                id: item.id,
                name: item.name,
                packageVersion: item.packageVersion,
                schemaVersion: item.schemaVersion || (item.packageVersion ? 'import-adapter/v1' : undefined),
                dataType: 'bank',
                source: 'system',
                fileTypes: ['xlsx', 'xls'],
                recommendedTemplateId: item.recommendedTemplateId,
            }));

        const userPackages = this.installedIndex.adapters.flatMap(entry => {
            const definition = this.installedPackages.get(entry.id);
            if (!definition) return [];
            return [packageInfo(definition, {
                recommendedTemplateId: entry.recommendedTemplateId,
                installedAt: entry.installedAt,
            })];
        });

        return [...systemPackages, ...userPackages];
    }

    getUserPackageDefinitions(): AnyDeclarativeBankStatementAdapterPackage[] {
        return this.installedIndex.adapters.flatMap(entry => {
            const definition = this.installedPackages.get(entry.id);
            return definition ? [structuredClone(definition)] : [];
        });
    }

    async importPackageDefinitions(rawPackages: unknown[]): Promise<string[]> {
        const parsedPackages = rawPackages.map((rawPackage, index) => {
            const parsed = parseDeclarativeBankStatementAdapterPackage(rawPackage);
            if (!parsed.success || !parsed.packageDefinition) {
                throw new Error(`配置包内第 ${index + 1} 个适配器结构无效：${parsed.errors.join('；')}`);
            }
            return parsed.packageDefinition;
        });
        const packageIds = new Set<string>();
        for (const packageDefinition of parsedPackages) {
            if (packageIds.has(packageDefinition.id)) {
                throw new Error(`配置包包含重复适配器：${packageDefinition.id}`);
            }
            packageIds.add(packageDefinition.id);
            const semantics = await this.validatePackageSemantics(packageDefinition, undefined, true);
            if (semantics.errors.length > 0) {
                throw new Error(`适配器“${packageDefinition.name}”校验失败：${semantics.errors.join('；')}`);
            }
        }

        const importedIds: string[] = [];
        for (const packageDefinition of parsedPackages) {
            await this.persistPackageDefinition(packageDefinition, true);
            importedIds.push(packageDefinition.id);
        }
        return importedIds;
    }

    async buildAiPrompt(sampleFilePath: string): Promise<import('../../common/types').ImportAdapterAiPromptResult> {
        const summary = buildSanitizedAdapterSampleSummary(sampleFilePath);
        const dataConfig = await this.dataConfigService.getDataConfig();
        const bankFields = dataConfig.bank?.fields || [];
        const standardFields = bankFields
            .map((field: any) => `${field.key}(${field.label}${field.required ? '，必填' : ''})`)
            .join('、');
        const requiredFields = bankFields
            .filter((field: any) => field.required)
            .map((field: any) => `${field.key}(${field.label})`)
            .join('、');
        const useWorkbookSchema = summary.sheetCount > 1;
        const schemaVersion = useWorkbookSchema ? 'import-adapter/v2' : 'import-adapter/v1';
        const skeleton = useWorkbookSchema
            ? buildV2AiSkeleton(summary.fileType)
            : buildV1AiSkeleton(summary.fileType);
        const prompt = [
            '你正在为本地数据分析系统编写银行流水结构适配包。',
            `只输出一个符合 ${schemaVersion} 的 JSON 对象，不要输出 Markdown，不要生成、引用或建议任何 JS/TS/Python 脚本。`,
            useWorkbookSchema
                ? '样本含多个 Sheet。请把实际有用的 Sheet 声明为任意命名的数据集，用表头特征识别；Sheet 名只能作为提示，不能作为唯一条件。'
                : '样本为单 Sheet。适配器负责定位表头、提取上下文、筛选交易行和关联字段模板。',
            useWorkbookSchema
                ? 'v2 的 fields 方向是“数据集规范字段 -> 原始表头别名数组”，templates.mappings 方向是“交易数据集或补全字段 -> 系统标准字段 key”。'
                : '字段模板 mappings 的方向必须是“原始表头或上下文标签 -> 系统标准字段 key”。',
            useWorkbookSchema
                ? '关系只能使用 text/account_number/card_number/id_card 精确标准化和 many_to_one；非交易数据集来源必须通过 via 关系链到达。不要使用姓名模糊关联。'
                : 'detect.header 与 normalize.header 都必须填写 expectedHeaders、requiredHeaders、minMatches；minMatches 不得大于 expectedHeaders 数量。',
            useWorkbookSchema
                ? '不要只处理必填字段。请扫描所有有用数据集：凡是能映射到系统标准字段、语义明确且可通过精确唯一关系取得的字段，都加入 fields、enrichments 和 templates.mappings；只有系统必填字段设置 required=true，仅提供可选补全值的数据集设置 required=false，可选字段或数据集缺失不得阻断导入。电话来源使用 phone 校验器。'
                : `templates.mappings 必须覆盖样本中可取得的全部系统必填字段：${requiredFields}。源文档不存在的必填字段不要虚构映射，运行时会保留对应标准字段并填空值；不得用 defaults 虚构姓名、账号或卡号，也不得重复 JSON key。若原始标签是“账号/卡号”等组合标签，还要映射运行时产生的规范标签“账号”和“卡号”，分别覆盖 account 与 card_number。`,
            useWorkbookSchema
                ? '可选字段按精确关系应补尽补。'
                : '除必填字段外，原始交易表或同 Sheet 上下文中存在的系统标准字段也应全部写入 mappings。若交易数据后有空行或“机构名称/制表人/日期/操作员”等页脚，必须设置 stopAtFirstBlankAfterData=true 或准确的 footerStartHints，不能把页脚当成交易。',
            useWorkbookSchema
                ? '组合字段可在 templates.columnSplits 中声明安全二分规则。'
                : '若一个原始列同时包含两个系统字段，可在 templates.columnSplits 中声明 digits、chinese_boundary、delimiter 或 fixed_length 二分规则；不要把拆分结果写入表头检测规则。',
            '若借贷方向使用 0/1、1/2 等银行专用编码，在 templates.debitCreditMappings 中将原始值映射为 inflow 或 outflow；未声明的值继续由系统自动判断。',
            `可用标准字段：${standardFields}`,
            '请以此结构生成完整 JSON：',
            JSON.stringify(skeleton, null, 2),
            '下面是本地生成的脱敏结构摘要。请根据占位符、标题、上下文标签和表头生成适配包：',
            JSON.stringify(summary, null, 2),
        ].join('\n\n');
        return { summary, prompt };
    }

    async validatePackage(
        packagePath: string,
        sampleFilePath: string,
        caseKnex: Knex,
        caseId: number | string,
    ): Promise<ImportAdapterValidationReport> {
        return (await this.prepareValidation(packagePath, sampleFilePath, caseKnex, caseId)).report;
    }

    async installPackage(
        packagePath: string,
        sampleFilePath: string,
        caseKnex: Knex,
        caseId: number | string,
        preferredSheetName?: string,
    ): Promise<InstallImportAdapterResult> {
        const prepared = await this.prepareValidation(
            packagePath,
            sampleFilePath,
            caseKnex,
            caseId,
            preferredSheetName,
        );
        if (!prepared.report.valid || !prepared.packageDefinition) {
            throw new Error(prepared.report.errors.join('；') || '适配包验证未通过');
        }

        const adapter = await this.persistPackageDefinition(prepared.packageDefinition, false);
        return { adapter, validation: prepared.report };
    }

    async deriveAndInstallPackage(
        request: DeriveImportAdapterRequest,
        caseKnex: Knex,
    ): Promise<InstallImportAdapterResult> {
        const sampleFileType = getAdapterSampleFileType(request.sampleFilePath);
        const dataConfig = await this.dataConfigService.getDataConfig();
        let basePackage: DeclarativeBankStatementAdapterPackage | undefined;

        if (request.baseAdapterId) {
            const candidatePackage = this.installedPackages.get(request.baseAdapterId)
                || getDeclarativeBankStatementAdapterPackage(request.baseAdapterId)
                || undefined;
            if (!candidatePackage || candidatePackage.schemaVersion !== 'import-adapter/v1') {
                throw new Error('当前适配器不是声明式 JSON 包，暂不能从导入页派生；请先扩展对应 DSL');
            }
            basePackage = candidatePackage;
        }

        const packageDefinition = buildDerivedImportAdapterPackage(
            request,
            sampleFileType,
            dataConfig,
            basePackage,
        );
        fs.mkdirSync(this.adapterDirectory, { recursive: true });
        const stagingPath = path.join(this.adapterDirectory, `.${packageDefinition.id}.draft.json`);

        try {
            fs.writeFileSync(stagingPath, `${JSON.stringify(packageDefinition, null, 2)}\n`, 'utf8');
            return await this.installPackage(
                stagingPath,
                request.sampleFilePath,
                caseKnex,
                request.caseId,
                request.sheetName,
            );
        } finally {
            if (fs.existsSync(stagingPath)) fs.unlinkSync(stagingPath);
        }
    }

    async removePackage(adapterId: string): Promise<boolean> {
        const entry = this.installedIndex.adapters.find(item => item.id === adapterId);
        if (!entry) {
            if (getBankStatementAdapterRegistrations().some(item => item.id === adapterId && item.source === 'system')) {
                throw new Error('系统内置适配器无法删除');
            }
            return false;
        }

        const nextIndex: InstalledAdapterIndex = {
            version: INDEX_VERSION,
            adapters: this.installedIndex.adapters.filter(item => item.id !== adapterId),
        };
        this.writeIndex(nextIndex);
        this.installedIndex = nextIndex;
        this.loadInstalledPackages();

        for (const templateId of entry.templateDbIds) {
            try {
                await this.importTemplateService.deleteImportTemplate(templateId);
            } catch (error) {
                logger.warn('[ImportAdapter] Failed to remove linked template', error);
            }
        }

        try {
            const packagePath = path.join(this.adapterDirectory, path.basename(entry.fileName));
            if (fs.existsSync(packagePath)) fs.unlinkSync(packagePath);
        } catch (error) {
            logger.warn('[ImportAdapter] Failed to remove inactive package file', error);
        }
        return true;
    }

    private async prepareValidation(
        packagePath: string,
        sampleFilePath: string,
        caseKnex: Knex,
        caseId: number | string,
        preferredSheetName?: string,
    ): Promise<PreparedValidation> {
        const baseReport = emptyReport();

        try {
            const packageDefinition = this.readPackageDefinition(packagePath);
            baseReport.packageInfo = packageInfo(packageDefinition);
            baseReport.sampleFileName = path.basename(sampleFilePath);

            const packageSemantics = await this.validatePackageSemantics(packageDefinition, sampleFilePath);
            baseReport.warnings.push(...packageSemantics.warnings);
            if (packageSemantics.errors.length > 0) {
                baseReport.errors.push(...packageSemantics.errors);
                return { packageDefinition, report: baseReport };
            }

            const execution = executeWorkbookAdapterPackage(
                packageDefinition,
                readBankStatementSampleSnapshots(sampleFilePath),
                preferredSheetName,
            );
            if (!execution.matched) {
                baseReport.errors.push('样本文件未命中该适配器的 detect 规则');
                return { packageDefinition, report: baseReport };
            }
            if (execution.records.length === 0) {
                baseReport.errors.push('适配器未能从样本中提取交易明细行');
                return { packageDefinition, report: baseReport };
            }
            const selectedTemplate = packageDefinition.templates[0];
            const rawRows = execution.records.map(record => record.values);
            const mapping = execution.mapping;
            const customValues = execution.customValues;
            const dataConfig = await this.dataConfigService.getDataConfig();
            const typeConfig = dataConfig[packageDefinition.dataType];
            if (!typeConfig) {
                baseReport.errors.push('系统缺少银行流水标准字段配置');
                return { packageDefinition, selectedTemplate, report: baseReport };
            }

            const mappingErrors: any[] = [];
            const mappedRows = rawRows.map(row => DataMapper.mapRow(
                row,
                mapping,
                customValues,
                typeConfig,
                mappingErrors,
                execution.columnSplits,
                execution.debitCreditMappings,
                { allowAbsentRequiredBankSourceFields: true },
            ));

            Object.assign(baseReport, {
                sheetName: execution.records[0]?.sheetName,
                confidence: execution.confidence,
                matchReason: execution.matchReason,
                headers: execution.headers,
                contextRows: execution.contextRows,
                previewRows: mappedRows.filter(Boolean).slice(0, 5),
                rowCount: rawRows.length,
                mappedFields: [...new Set([
                    ...Object.values(selectedTemplate.mappings),
                    ...(selectedTemplate.columnSplits || []).flatMap(rule => [
                        rule.firstTargetField,
                        rule.secondTargetField,
                    ]),
                ])],
                warnings: [...baseReport.warnings, ...execution.warnings],
                skippedCount: mappingErrors.length,
                validationErrors: mappingErrors,
                datasetSummaries: execution.datasetSummaries,
                resolutionEvidence: execution.records.flatMap(record => (
                    Object.entries(record.evidence).map(([targetField, evidence]) => ({
                        transactionRowNumber: record.rowNumber,
                        targetField,
                        ...evidence,
                    }))
                )),
            });

            if (execution.errors.length > 0) {
                baseReport.errors.push(...execution.errors);
                return { packageDefinition, selectedTemplate, report: baseReport };
            }

            if (mappingErrors.length > 0) {
                baseReport.errors.push(...toValidationErrorMessages(baseReport));
                return { packageDefinition, selectedTemplate, report: baseReport };
            }

            const dryRunSkipped: any[] = [];
            const importResult = await DataImporter.validateFromArray(caseKnex, {
                caseId,
                dataType: packageDefinition.dataType,
                data: rawRows,
                mapping,
                customValues,
                columnSplits: execution.columnSplits,
                debitCreditMappings: execution.debitCreditMappings,
                skippedRows: dryRunSkipped,
            });
            baseReport.importedCount = importResult.importedCount || 0;
            baseReport.duplicateCount = importResult.duplicateCount || 0;
            baseReport.skippedCount = importResult.skippedCount || dryRunSkipped.length;
            baseReport.validationErrors = importResult.validationErrors || dryRunSkipped;

            const accountedRows = baseReport.importedCount + baseReport.duplicateCount;
            if (!importResult.success) {
                baseReport.errors.push(importResult.message || '真实导入链路 dry-run 失败');
            }
            if (baseReport.skippedCount > 0) {
                baseReport.errors.push(...toValidationErrorMessages(baseReport));
            }
            if (accountedRows !== rawRows.length) {
                baseReport.errors.push(`样本共 ${rawRows.length} 条候选流水，仅有 ${accountedRows} 条通过入库链路`);
            }

            baseReport.valid = baseReport.errors.length === 0;
            return { packageDefinition, selectedTemplate, report: baseReport };
        } catch (error: any) {
            baseReport.errors.push(error?.message || '适配包验证失败');
            return { report: baseReport };
        }
    }

    private async persistPackageDefinition(
        packageDefinition: AnyDeclarativeBankStatementAdapterPackage,
        overwrite: boolean,
    ): Promise<ImportAdapterPackageInfo> {
        const existingEntry = this.installedIndex.adapters.find(item => item.id === packageDefinition.id);
        if (!overwrite && this.isInstalled(packageDefinition.id)) {
            throw new Error(`适配器“${packageDefinition.id}”已经安装，请先删除旧版本`);
        }
        if (!existingEntry && getBankStatementAdapterRegistrations().some(
            item => item.id === packageDefinition.id && item.source === 'system',
        )) {
            throw new Error(`适配器“${packageDefinition.id}”与系统内置适配器冲突`);
        }

        fs.mkdirSync(this.adapterDirectory, { recursive: true });
        const finalFileName = `${packageDefinition.id}-${packageDefinition.packageVersion}.json`;
        const finalPath = path.join(this.adapterDirectory, finalFileName);
        const tempPath = `${finalPath}.${process.pid}.tmp`;
        const backupPath = `${finalPath}.${process.pid}.bak`;
        const savedTemplateIds: number[] = [];
        const previousIndex = this.installedIndex;
        let indexWritten = false;
        let packageWritten = false;
        let previousPackageBackedUp = false;

        try {
            fs.writeFileSync(tempPath, `${JSON.stringify(packageDefinition, null, 2)}\n`, 'utf8');
            for (const template of packageDefinition.templates) {
                const templateId = await this.importTemplateService.saveImportTemplate({
                    name: template.name,
                    dataType: packageDefinition.dataType,
                    mappings: buildImportMapping(template),
                    defaults: template.defaults,
                    columnSplits: template.columnSplits,
                    debitCreditMappings: template.debitCreditMappings,
                    adapterId: packageDefinition.id,
                    adapterVersion: packageDefinition.packageVersion,
                    templateKey: template.id,
                    source: 'user',
                    overwrite,
                });
                savedTemplateIds.push(templateId);
            }

            if (fs.existsSync(finalPath)) {
                if (existingEntry?.fileName === finalFileName) {
                    if (fs.existsSync(backupPath)) fs.unlinkSync(backupPath);
                    fs.renameSync(finalPath, backupPath);
                    previousPackageBackedUp = true;
                } else {
                    fs.unlinkSync(finalPath);
                }
            }
            fs.renameSync(tempPath, finalPath);
            packageWritten = true;
            const installedAt = new Date().toISOString();
            const recommendedTemplateId = savedTemplateIds[0] !== undefined
                ? `user_tpl_${savedTemplateIds[0]}`
                : undefined;
            const entry: InstalledAdapterEntry = {
                id: packageDefinition.id,
                fileName: finalFileName,
                templateDbIds: savedTemplateIds,
                recommendedTemplateId,
                installedAt,
            };
            const nextIndex: InstalledAdapterIndex = {
                version: INDEX_VERSION,
                adapters: [
                    ...previousIndex.adapters.filter(item => item.id !== packageDefinition.id),
                    entry,
                ],
            };
            this.writeIndex(nextIndex);
            indexWritten = true;
            this.installedIndex = nextIndex;
            this.loadInstalledPackages();

            for (const templateId of existingEntry?.templateDbIds || []) {
                if (!savedTemplateIds.includes(templateId)) {
                    await this.importTemplateService.deleteImportTemplate(templateId);
                }
            }
            if (existingEntry && existingEntry.fileName !== finalFileName) {
                const oldPath = path.join(this.adapterDirectory, path.basename(existingEntry.fileName));
                if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
            }
            if (previousPackageBackedUp && fs.existsSync(backupPath)) {
                fs.unlinkSync(backupPath);
            }
            return packageInfo(packageDefinition, { recommendedTemplateId, installedAt });
        } catch (error) {
            this.installedIndex = previousIndex;
            if (indexWritten) {
                try {
                    this.writeIndex(previousIndex);
                    this.loadInstalledPackages();
                } catch (cleanupError) {
                    logger.error('[ImportAdapter] Failed to restore adapter index after install failure', cleanupError);
                }
            }
            if (!existingEntry) {
                for (const templateId of savedTemplateIds) {
                    try {
                        await this.importTemplateService.deleteImportTemplate(templateId);
                    } catch (cleanupError) {
                        logger.warn('[ImportAdapter] Failed to clean up template after install failure', cleanupError);
                    }
                }
            }
            for (const candidatePath of [tempPath, ...(packageWritten ? [finalPath] : [])]) {
                try {
                    if (fs.existsSync(candidatePath)) fs.unlinkSync(candidatePath);
                } catch (cleanupError) {
                    logger.warn('[ImportAdapter] Failed to clean up package file', cleanupError);
                }
            }
            if (previousPackageBackedUp && fs.existsSync(backupPath)) {
                fs.renameSync(backupPath, finalPath);
            }
            throw error;
        }
    }

    private readPackageDefinition(packagePath: string): AnyDeclarativeBankStatementAdapterPackage {
        if (!fs.existsSync(packagePath)) throw new Error('适配包文件不存在');
        const stats = fs.statSync(packagePath);
        if (stats.size > MAX_PACKAGE_BYTES) throw new Error('适配包不能超过 1MB');

        let rawPackage: unknown;
        try {
            rawPackage = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
        } catch (error: any) {
            throw new Error(`适配包不是有效 JSON：${error.message}`);
        }

        const parsed = parseDeclarativeBankStatementAdapterPackage(rawPackage);
        if (!parsed.success || !parsed.packageDefinition) {
            throw new Error(`适配包结构校验失败：${parsed.errors.join('；')}`);
        }
        return parsed.packageDefinition;
    }

    private async validatePackageSemantics(
        packageDefinition: AnyDeclarativeBankStatementAdapterPackage,
        sampleFilePath?: string,
        allowInstalled = false,
    ): Promise<{ errors: string[]; warnings: string[] }> {
        const errors: string[] = [];
        const warnings: string[] = [];
        if (sampleFilePath) {
            const sampleType = getAdapterSampleFileType(sampleFilePath);
            if (!packageDefinition.fileTypes.includes(sampleType)) {
                errors.push(`样本格式 ${sampleType} 不在适配包 fileTypes 中`);
            }
        }

        const targetApp = packageDefinition.targetApp;
        if (targetApp?.minVersion && compareSemanticVersions(this.appVersion, targetApp.minVersion) < 0) {
            errors.push(`当前软件版本 ${this.appVersion} 低于适配包要求的 ${targetApp.minVersion}`);
        }
        if (targetApp?.maxTestedVersion
            && compareSemanticVersions(this.appVersion, targetApp.maxTestedVersion) > 0) {
            warnings.push(`当前软件版本 ${this.appVersion} 高于适配包已测试版本 ${targetApp.maxTestedVersion}`);
        }

        const systemIds = new Set(getBankStatementAdapterRegistrations()
            .filter(item => item.source === 'system')
            .map(item => item.id));
        if (systemIds.has(packageDefinition.id)) {
            errors.push('适配包 ID 与系统内置适配器冲突');
        }
        if (!allowInstalled && this.installedIndex.adapters.some(item => item.id === packageDefinition.id)) {
            errors.push(`适配器“${packageDefinition.id}”已经安装，请先删除旧版本`);
        }

        const dataConfig = await this.dataConfigService.getDataConfig();
        const allowedFieldKeys = new Set<string>((dataConfig.bank?.fields || []).map((field: any) => field.key));
        const unknownFieldKeys = getUnknownTemplateFieldKeys(packageDefinition, allowedFieldKeys);
        if (packageDefinition.schemaVersion === 'import-adapter/v2') {
            for (const enrichment of packageDefinition.workbook.enrichments || []) {
                if (!allowedFieldKeys.has(enrichment.targetField)) {
                    unknownFieldKeys.push(enrichment.targetField);
                }
            }
            const uncoveredFields = getUncoveredReachableStandardFields(
                packageDefinition,
                allowedFieldKeys,
            );
            if (uncoveredFields.length > 0) {
                warnings.push(`以下可达标准字段尚未映射或补全：${uncoveredFields.join('、')}`);
            }
        }
        if (unknownFieldKeys.length > 0) {
            errors.push(`字段模板包含未知标准字段：${[...new Set(unknownFieldKeys)].sort().join('、')}`);
        }

        return { errors, warnings };
    }

    private isInstalled(adapterId: string): boolean {
        return this.installedIndex.adapters.some(item => item.id === adapterId)
            || getBankStatementAdapterRegistrations().some(item => item.id === adapterId && item.source === 'system');
    }

    private loadInstalledPackages(): void {
        fs.mkdirSync(this.adapterDirectory, { recursive: true });
        this.installedPackages.clear();
        this.installedIndex = this.readIndex();
        const registryPackages: Array<{
            packageDefinition: AnyDeclarativeBankStatementAdapterPackage;
            recommendedTemplateId?: string;
        }> = [];

        for (const entry of this.installedIndex.adapters) {
            try {
                const filePath = path.join(this.adapterDirectory, path.basename(entry.fileName));
                const definition = this.readPackageDefinition(filePath);
                if (definition.id !== entry.id) {
                    throw new Error(`索引 ID ${entry.id} 与适配包 ID ${definition.id} 不一致`);
                }
                this.installedPackages.set(entry.id, definition);
                registryPackages.push({
                    packageDefinition: definition,
                    recommendedTemplateId: entry.recommendedTemplateId,
                });
            } catch (error) {
                logger.warn(`[ImportAdapter] Skipping invalid installed adapter ${entry.id}`, error);
            }
        }

        replaceUserBankStatementAdapterPackages(registryPackages);
    }

    private readIndex(): InstalledAdapterIndex {
        if (!fs.existsSync(this.indexPath)) {
            return { version: INDEX_VERSION, adapters: [] };
        }

        try {
            const value = JSON.parse(fs.readFileSync(this.indexPath, 'utf8')) as InstalledAdapterIndex;
            if (value.version !== INDEX_VERSION || !Array.isArray(value.adapters)) {
                throw new Error('索引版本或结构无效');
            }
            return value;
        } catch (error) {
            logger.warn('[ImportAdapter] Invalid adapter index, user adapters are disabled', error);
            return { version: INDEX_VERSION, adapters: [] };
        }
    }

    private writeIndex(index: InstalledAdapterIndex): void {
        fs.mkdirSync(this.adapterDirectory, { recursive: true });
        const tempPath = `${this.indexPath}.tmp`;
        fs.writeFileSync(tempPath, `${JSON.stringify(index, null, 2)}\n`, 'utf8');
        fs.renameSync(tempPath, this.indexPath);
    }
}
