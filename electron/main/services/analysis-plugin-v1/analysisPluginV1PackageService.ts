import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import knex, { type Knex } from 'knex';

import {
    parseAnalysisPluginV1Package,
    resolveAnalysisPluginV1Params,
    type AnalysisPluginV1Package,
    type AnalysisPluginV1ValidationReport,
    type InstallAnalysisPluginV1Request,
    type InstallAnalysisPluginV1Result,
    type InstalledAnalysisPluginV1Info,
} from '../../../common/analysisPluginV1';
import { executeAnalysisPluginV1, type AnalysisPluginExecutionBudget } from './analysisPluginExecution';
import { constrainAnalysisPluginV1Budget } from './analysisPluginV1Budgets';
import { compileAnalysisResultVue, type CompiledAnalysisResultVue } from './resultVueCompiler';
import { createSyntheticFixtureDataSdk } from './syntheticFixtureDataSdk';
import { createTemporaryOutputSdk } from './temporaryOutputSdk';
import type { AnalysisPluginV1DatasetProvider } from './analysisPluginV1DatasetProvider';
import { getSchemaFields, getTableName } from '../data-schema/schemaFields';
import { runDeclarativeAnalysisPluginV1Query } from './declarativeAnalysisQuery';

const MAX_PACKAGE_FILE_BYTES = 5_000_000;
const FOLDER_MANIFEST_FILE = 'manifest.json';
const FOLDER_ALGORITHM_FILE = 'index.js';
const FOLDER_RESULT_FILE = 'result.vue';
const INSTALLED_RECORD_SCHEMA = 'analysis-plugin-installed/v1';
const VALIDATION_BUDGET_LIMITS: AnalysisPluginExecutionBudget = {
    maxDurationMs: 2_000,
    maxQueries: 200,
    maxRowsRead: 20_000,
    maxResultRows: 10_000,
    maxMemoryMb: 256,
    maxTempStorageMb: 64,
};

interface InstalledAnalysisPluginV1Record {
    schemaVersion: typeof INSTALLED_RECORD_SCHEMA;
    source: 'user';
    installedAt: string;
    packageHash: string;
    packageDefinition: AnalysisPluginV1Package;
    resultArtifact: CompiledAnalysisResultVue;
}

interface ValidatedPackage {
    report: AnalysisPluginV1ValidationReport;
    packageDefinition?: AnalysisPluginV1Package;
    resultArtifact?: CompiledAnalysisResultVue;
}

export interface LoadedAnalysisPluginV1SourcePackage {
    packageDefinition: AnalysisPluginV1Package;
    packageHash: string;
}

export interface InstalledAnalysisPluginV1Package {
    packageDefinition: AnalysisPluginV1Package;
    resultArtifact: CompiledAnalysisResultVue;
}

export interface AnalysisPluginV1PackageServiceOptions {
    rootDir: string;
    systemPluginIds?: () => Iterable<string>;
}

function sha256(value: Buffer | string): string {
    return createHash('sha256').update(value).digest('hex');
}

function parseJson(value: Buffer, label: string): unknown {
    try {
        return JSON.parse(value.toString('utf8').replace(/^\uFEFF/, ''));
    } catch (error) {
        throw new Error(`${label} JSON 解析失败：${error instanceof Error ? error.message : String(error)}`);
    }
}

function readPackageFile(filePath: string, label: string, required = true): Buffer | undefined {
    if (!fs.existsSync(filePath)) {
        if (required) throw new Error(`算法目录缺少 ${label}`);
        return undefined;
    }
    const stat = fs.lstatSync(filePath);
    if (stat.isSymbolicLink() || !stat.isFile()) throw new Error(`${label} 必须是普通文件`);
    if (stat.size > MAX_PACKAGE_FILE_BYTES) throw new Error(`${label} 不能超过 ${MAX_PACKAGE_FILE_BYTES} 字节`);
    return fs.readFileSync(filePath);
}

function inferFolderResult(
    declared: unknown,
    hasResultVue: boolean,
): Record<string, unknown> | unknown {
    if (hasResultVue) return { mode: 'vue', entry: FOLDER_RESULT_FILE };
    if (!declared || typeof declared !== 'object' || Array.isArray(declared)) return declared;
    const result = declared as Record<string, unknown>;
    if (result.mode === 'generic') return result;
    if (result.mode === undefined && typeof result.dataset === 'string' && Array.isArray(result.columns)) {
        return { ...result, mode: 'generic' };
    }
    return result;
}

function assembleFolderPackage(manifestInput: unknown, algorithmSource?: string, resultSource?: string): unknown {
    if (!manifestInput || typeof manifestInput !== 'object' || Array.isArray(manifestInput)) {
        throw new Error('manifest.json 必须包含 JSON 对象');
    }
    const source = manifestInput as Record<string, unknown>;
    const nestedManifest = source.manifest && typeof source.manifest === 'object' && !Array.isArray(source.manifest)
        ? source.manifest as Record<string, unknown>
        : undefined;
    const packageManifest = nestedManifest
        ? { ...nestedManifest }
        : Object.fromEntries(Object.entries(source).filter(([key]) => ![
            'schemaVersion', 'packageVersion', 'version', 'tests', 'entry', 'ui', 'order',
        ].includes(key)));
    packageManifest.result = inferFolderResult(packageManifest.result, Boolean(resultSource));
    return {
        schemaVersion: source.schemaVersion || 'analysis-plugin/v1',
        packageVersion: source.packageVersion || source.version,
        manifest: packageManifest,
        files: {
            ...(algorithmSource ? { 'algorithm.js': algorithmSource } : {}),
            ...(resultSource ? { 'result.vue': resultSource } : {}),
        },
        tests: source.tests,
    };
}

function readSourcePackage(sourcePath: string): { input: unknown; packageHash: string } {
    const sourceStat = fs.lstatSync(sourcePath);
    if (sourceStat.isSymbolicLink()) throw new Error('算法包路径不能是符号链接');
    if (sourceStat.isDirectory()) {
        const manifestRaw = readPackageFile(path.join(sourcePath, FOLDER_MANIFEST_FILE), FOLDER_MANIFEST_FILE)!;
        const manifestInput = parseJson(manifestRaw, FOLDER_MANIFEST_FILE);
        const manifestRecord = manifestInput && typeof manifestInput === 'object' && !Array.isArray(manifestInput)
            ? manifestInput as Record<string, any>
            : {};
        const executionMode = manifestRecord.manifest?.execution?.mode || manifestRecord.execution?.mode;
        const algorithmRaw = readPackageFile(
            path.join(sourcePath, FOLDER_ALGORITHM_FILE),
            FOLDER_ALGORITHM_FILE,
            executionMode !== 'declarative-query',
        );
        const resultRaw = readPackageFile(path.join(sourcePath, FOLDER_RESULT_FILE), FOLDER_RESULT_FILE, false);
        const totalBytes = manifestRaw.length + (algorithmRaw?.length || 0) + (resultRaw?.length || 0);
        if (totalBytes > MAX_PACKAGE_FILE_BYTES) {
            throw new Error(`算法目录总大小不能超过 ${MAX_PACKAGE_FILE_BYTES} 字节`);
        }
        const hash = createHash('sha256');
        [
            [FOLDER_MANIFEST_FILE, manifestRaw],
            ...(algorithmRaw ? [[FOLDER_ALGORITHM_FILE, algorithmRaw] as const] : []),
            ...(resultRaw ? [[FOLDER_RESULT_FILE, resultRaw] as const] : []),
        ].forEach(([name, content]) => {
            hash.update(name);
            hash.update('\0');
            hash.update(content);
            hash.update('\0');
        });
        return {
            input: assembleFolderPackage(
                manifestInput,
                algorithmRaw?.toString('utf8').replace(/^\uFEFF/, ''),
                resultRaw?.toString('utf8').replace(/^\uFEFF/, ''),
            ),
            packageHash: hash.digest('hex'),
        };
    }
    if (!sourceStat.isFile()) throw new Error('算法包路径必须是文件夹或 JSON 文件');
    if (path.extname(sourcePath).toLowerCase() !== '.json') throw new Error('兼容算法包必须是 .json 文件');
    if (sourceStat.size > MAX_PACKAGE_FILE_BYTES) throw new Error(`算法包文件不能超过 ${MAX_PACKAGE_FILE_BYTES} 字节`);
    const raw = fs.readFileSync(sourcePath);
    return { input: parseJson(raw, '算法包'), packageHash: sha256(raw) };
}

export function loadAnalysisPluginV1SourcePackage(sourcePath: string): LoadedAnalysisPluginV1SourcePackage {
    const source = readSourcePackage(sourcePath);
    const parsed = parseAnalysisPluginV1Package(source.input);
    if (!parsed.success || !parsed.packageDefinition) {
        throw new Error(`算法包格式无效：${parsed.errors.join('; ')}`);
    }
    return {
        packageDefinition: parsed.packageDefinition,
        packageHash: source.packageHash,
    };
}

function sameValues(left: string[], right: string[]): boolean {
    return [...left].sort().join('\u0000') === [...right].sort().join('\u0000');
}

async function createDeclarativeFixtureDatabase(
    packageDefinition: AnalysisPluginV1Package,
    fixtures: Record<string, Array<Record<string, unknown>>>,
): Promise<Knex> {
    const fixtureKnex = knex({ client: 'sqlite3', connection: { filename: ':memory:' }, useNullAsDefault: true });
    try {
        for (const [dataType, capability] of Object.entries(packageDefinition.manifest.capabilities.data)) {
            const tableName = await getTableName(dataType);
            const fixtureRows = fixtures[dataType] || [];
            const fields = Array.from(new Set([...capability.requiredFields, ...capability.optionalFields]));
            await fixtureKnex.schema.createTable(tableName, (table) => {
                fields.forEach((field) => {
                    const values = fixtureRows.map(row => row[field]).filter(value => value !== null && value !== undefined);
                    if (values.some(value => typeof value === 'number')) table.float(field);
                    else if (values.some(value => typeof value === 'boolean')) table.boolean(field);
                    else table.text(field);
                });
            });
            if (fixtureRows.length) await fixtureKnex.batchInsert(tableName, fixtureRows, 250);
        }
        return fixtureKnex;
    } catch (error) {
        await fixtureKnex.destroy();
        throw error;
    }
}

function recordToInfo(record: InstalledAnalysisPluginV1Record): InstalledAnalysisPluginV1Info {
    const { manifest } = record.packageDefinition;
    return {
        id: manifest.id,
        name: manifest.name,
        version: record.packageDefinition.packageVersion,
        packageVersion: record.packageDefinition.packageVersion,
        description: manifest.description,
        category: manifest.category,
        icon: manifest.icon,
        tags: manifest.tags || [],
        source: 'user',
        protocol: 'analysis-plugin/v1',
        resultMode: manifest.result.mode,
        installedAt: record.installedAt,
        packageHash: record.packageHash,
        params: manifest.params,
        scope: manifest.scope,
        capabilities: manifest.capabilities,
        deletable: true,
    };
}

function jsonForSource(value: unknown): string {
    return JSON.stringify(value).replace(/</g, '\\u003c');
}

export function createGenericResultVue(packageDefinition: AnalysisPluginV1Package): string {
    if (packageDefinition.manifest.result.mode !== 'generic') throw new Error('Generic result definition is required');
    const result = packageDefinition.manifest.result;
    return `
<template>
  <main class="generic-result">
    <div class="table-wrap">
      <table>
        <thead><tr><th class="sequence">序号</th><th v-for="column in columns" :key="column.key">{{ column.label }}</th><th v-if="hasDrilldown" class="action">操作</th></tr></thead>
        <tbody>
          <tr v-for="(row, index) in rows" :key="row.id ?? index">
            <td class="sequence">{{ index + 1 }}</td>
            <td v-for="column in columns" :key="column.key" :class="column.align || ''">{{ formatCell(row[column.key], column.format) }}</td>
            <td v-if="hasDrilldown" class="action">
              <button v-if="getRowIds(row).length" type="button" class="detail" @click="openDetail(row)">查看</button>
              <span v-else>-</span>
            </td>
          </tr>
          <tr v-if="!loading && rows.length === 0"><td :colspan="columns.length + 1 + (hasDrilldown ? 1 : 0)" class="empty">暂无结果</td></tr>
        </tbody>
      </table>
    </div>
    <footer v-if="nextCursor"><button type="button" :disabled="loading" @click="loadNext">{{ loading ? '加载中' : '加载更多' }}</button></footer>
  </main>
</template>
<script setup>
import { computed, onMounted, ref } from 'vue'
const props = defineProps({ result: { type: Object, required: true }, resultSdk: { type: Object, required: true } })
const columns = ${jsonForSource(result.columns)}.filter(column => !['index', 'row_id', 'row_ids'].includes(column.key))
const rows = ref([])
const nextCursor = ref(null)
const loading = ref(false)
const datasetId = props.result.datasets.find(item => item.name === ${jsonForSource(result.dataset)})?.datasetId
const getRowIds = (row) => {
  let values = row?.row_ids
  if (typeof values === 'string') {
    try { values = JSON.parse(values) } catch { values = values.split(',') }
  }
  if (!Array.isArray(values)) values = row?.row_id === undefined || row?.row_id === null ? [] : [row.row_id]
  return Array.from(new Set(values.filter(value => (
    (typeof value === 'number' && Number.isFinite(value)) || (typeof value === 'string' && value.trim())
  )))).slice(0, 200)
}
const hasDrilldown = computed(() => typeof props.resultSdk.openTransactionRows === 'function')
const openDetail = async (row) => {
  const rowIds = getRowIds(row)
  if (rowIds.length) await props.resultSdk.openTransactionRows({ rowIds })
}
const formatCell = (value, format) => {
  if (value === null || value === undefined || value === '') return '-'
  if (format === 'currency') return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (format === 'number') return Number(value || 0).toLocaleString('zh-CN')
  if (format === 'percent') return (Number(value || 0) * 100).toFixed(2) + '%'
  if (format === 'boolean') return value ? '是' : '否'
  if (format === 'date' || format === 'datetime') {
    const date = new Date(value)
    if (!Number.isNaN(date.getTime())) return format === 'date' ? date.toLocaleDateString('zh-CN') : date.toLocaleString('zh-CN')
  }
  return String(value)
}
const loadNext = async () => {
  if (!datasetId || loading.value) return
  loading.value = true
  try {
    const page = await props.resultSdk.queryDataset({ datasetId, cursor: nextCursor.value, limit: 100 })
    rows.value.push(...(page.rows || []))
    nextCursor.value = page.nextCursor || null
  } finally {
    loading.value = false
  }
}
onMounted(loadNext)
</script>
<style scoped>
* { box-sizing: border-box; }
.generic-result { min-height: 100vh; color: #202124; background: #fff; font: 14px/1.5 Arial, sans-serif; }
.table-wrap { width: 100%; overflow: auto; }
table { width: 100%; border-collapse: collapse; table-layout: auto; }
th, td { padding: 10px 12px; border-bottom: 1px solid #e4e7ed; text-align: left; white-space: nowrap; }
th { position: sticky; top: 0; background: #f5f7fa; color: #606266; font-weight: 600; }
.sequence { width: 68px; text-align: center; }
.action { position: sticky; right: 0; width: 76px; background: #fff; text-align: center; }
th.action { background: #f5f7fa; }
td.center, th.center { text-align: center; }
td.right, th.right { text-align: right; }
.empty { padding: 36px; color: #909399; text-align: center; }
footer { padding: 12px; border-top: 1px solid #e4e7ed; text-align: center; }
button { min-height: 32px; padding: 0 14px; border: 1px solid #c0c4cc; background: #fff; color: #303133; cursor: pointer; }
button.detail { min-height: auto; padding: 0; border: 0; color: #409eff; }
button:disabled { cursor: default; opacity: .6; }
</style>`;
}

export class AnalysisPluginV1PackageService {
    private readonly rootDir: string;
    private readonly systemPluginIds: () => Iterable<string>;
    private readonly installed = new Map<string, InstalledAnalysisPluginV1Record>();

    constructor(options: AnalysisPluginV1PackageServiceOptions) {
        this.rootDir = path.resolve(options.rootDir);
        this.systemPluginIds = options.systemPluginIds || (() => []);
        fs.mkdirSync(this.rootDir, { recursive: true });
        this.loadInstalledRecords();
    }

    async validatePackageFile(sourcePath: string): Promise<AnalysisPluginV1ValidationReport> {
        return (await this.validatePackage(sourcePath)).report;
    }

    async installPackageFile(request: InstallAnalysisPluginV1Request): Promise<InstallAnalysisPluginV1Result> {
        const validated = await this.validatePackage(request.sourcePath);
        if (!validated.report.valid || !validated.packageDefinition || !validated.resultArtifact) {
            if (validated.report.valid && !validated.resultArtifact) {
                validated.report.valid = false;
                validated.report.errors.push('算法结果页编译产物缺失，安装已中止');
            }
            return { installed: false, report: validated.report };
        }
        if (!request.expectedPackageHash || request.expectedPackageHash !== validated.report.packageHash) {
            return {
                installed: false,
                report: {
                    ...validated.report,
                    valid: false,
                    errors: [...validated.report.errors, '算法包在验证后已变化，请重新验证并确认安装'],
                },
            };
        }

        const record: InstalledAnalysisPluginV1Record = {
            schemaVersion: INSTALLED_RECORD_SCHEMA,
            source: 'user',
            installedAt: new Date().toISOString(),
            packageHash: validated.report.packageHash,
            packageDefinition: validated.packageDefinition,
            resultArtifact: validated.resultArtifact,
        };
        this.writeRecordAtomically(record);
        this.installed.set(record.packageDefinition.manifest.id, record);
        return {
            installed: true,
            plugin: recordToInfo(record),
            report: validated.report,
        };
    }

    listInstalled(): InstalledAnalysisPluginV1Info[] {
        return Array.from(this.installed.values())
            .map(recordToInfo)
            .sort((left, right) => left.name.localeCompare(right.name, 'zh-CN'));
    }

    getInstalled(pluginId: string): InstalledAnalysisPluginV1Package | undefined {
        const record = this.installed.get(pluginId);
        if (!record) return undefined;
        return {
            packageDefinition: record.packageDefinition,
            resultArtifact: record.resultArtifact,
        };
    }

    removeInstalled(pluginId: string): boolean {
        const record = this.installed.get(pluginId);
        if (!record) return false;
        const targetPath = this.recordPath(pluginId);
        if (fs.existsSync(targetPath)) fs.rmSync(targetPath, { force: true });
        this.installed.delete(pluginId);
        return true;
    }

    private async validatePackage(sourcePath: string): Promise<ValidatedPackage> {
        const report: AnalysisPluginV1ValidationReport = {
            valid: false,
            errors: [],
            warnings: [],
            dryRuns: [],
            replacement: { willReplace: false },
        };
        let input: unknown;
        try {
            const source = readSourcePackage(sourcePath);
            input = source.input;
            report.packageHash = source.packageHash;
        } catch (error) {
            report.errors.push(error instanceof Error ? error.message : String(error));
            return { report };
        }
        const parsed = parseAnalysisPluginV1Package(input);
        if (!parsed.success || !parsed.packageDefinition) {
            report.errors.push(...parsed.errors);
            return { report };
        }

        const packageDefinition = parsed.packageDefinition;
        const { manifest } = packageDefinition;
        report.packageVersion = packageDefinition.packageVersion;
        report.manifest = manifest;
        const existing = this.installed.get(manifest.id);
        report.replacement = {
            willReplace: Boolean(existing),
            installedVersion: existing?.packageDefinition.packageVersion,
        };

        if (new Set(this.systemPluginIds()).has(manifest.id)) {
            report.errors.push(`算法 ID ${manifest.id} 属于系统预制算法，用户包不能覆盖系统 ID`);
            return { report, packageDefinition };
        }

        let resultArtifact: CompiledAnalysisResultVue | undefined;
        try {
            if (manifest.result.mode === 'vue') {
                resultArtifact = await compileAnalysisResultVue(packageDefinition.files['result.vue'] || '');
                report.compilation = {
                    mode: 'vue',
                    sourceHash: resultArtifact.sourceHash,
                    codeHash: resultArtifact.codeHash,
                    dependencies: resultArtifact.dependencies,
                };
            } else {
                resultArtifact = await compileAnalysisResultVue(createGenericResultVue(packageDefinition));
                report.compilation = {
                    mode: 'generic',
                    sourceHash: resultArtifact.sourceHash,
                    codeHash: resultArtifact.codeHash,
                    dependencies: resultArtifact.dependencies,
                };
            }
        } catch (error) {
            report.errors.push(`结果页编译失败：${error instanceof Error ? error.message : String(error)}`);
            return { report, packageDefinition };
        }

        for (const [dataType, capability] of Object.entries(manifest.capabilities.data)) {
            const configured = await getSchemaFields(dataType);
            if (configured.length === 0) {
                report.errors.push(`数据类型未在 DataDictionary 中配置：${dataType}`);
                continue;
            }
            const allowed = new Set([...configured.map(field => field.key), 'id', 'row_hash', 'created_at', 'updated_at', 'extra_data']);
            const invalidFields = [...capability.requiredFields, ...capability.optionalFields].filter(field => !allowed.has(field));
            if (invalidFields.length > 0) {
                report.errors.push(`数据类型 ${dataType} 使用了 DataDictionary 未定义字段：${invalidFields.join('、')}`);
            }
        }
        if (report.errors.length > 0) return { report, packageDefinition, resultArtifact };

        const validationBudget = constrainAnalysisPluginV1Budget(manifest.budget, VALIDATION_BUDGET_LIMITS);
        if (Object.keys(validationBudget).some(key => (
            validationBudget[key as keyof AnalysisPluginExecutionBudget]
            !== manifest.budget[key as keyof AnalysisPluginExecutionBudget]
        ))) {
            report.warnings.push('安装 dry-run 使用系统验证上限，实际运行仍受 manifest 预算和系统硬上限共同限制');
        }

        for (const test of packageDefinition.tests) {
            const startedAt = Date.now();
            const temporaryOutput = createTemporaryOutputSdk(`dry-run-${test.id}-${randomUUID()}`);
            let declarativeDb: Knex | undefined;
            let declarativeCleanup: (() => Promise<void>) | undefined;
            try {
                const params = resolveAnalysisPluginV1Params(manifest.params, test.params);
                if (!params.success) throw new Error(params.errors.join('; '));
                const algorithmSource = packageDefinition.files['algorithm.js'];
                const execution = manifest.execution?.mode === 'declarative-query'
                    ? await (async () => {
                        declarativeDb = await createDeclarativeFixtureDatabase(packageDefinition, test.fixtures);
                        const result = await runDeclarativeAnalysisPluginV1Query({
                            caseKnex: declarativeDb,
                            executionId: `dry-run-${test.id}-${randomUUID()}`,
                            packageDefinition,
                            resultArtifact: resultArtifact!,
                            selection: test.selection,
                            params: params.values,
                            ignoreSelectionScope: true,
                        });
                        declarativeCleanup = result.cleanup;
                        return result;
                    })()
                    : await executeAnalysisPluginV1(
                        algorithmSource || '',
                        { params: params.values, selection: test.selection },
                        {
                            capabilities: manifest.capabilities.data,
                            budget: validationBudget,
                            data: createSyntheticFixtureDataSdk(test.fixtures),
                            output: temporaryOutput,
                        },
                    );
                const actualDatasets = execution.result.datasets.map(dataset => dataset.name);
                if (test.expect.datasets && !sameValues(actualDatasets, test.expect.datasets)) {
                    throw new Error(`期望数据集 ${test.expect.datasets.join(', ') || '(空)'}，实际为 ${actualDatasets.join(', ') || '(空)'}`);
                }
                if (manifest.result.mode === 'generic' && !actualDatasets.includes(manifest.result.dataset)) {
                    throw new Error(`generic 结果要求返回数据集 ${manifest.result.dataset}`);
                }
                if (manifest.result.mode === 'generic') {
                    const genericResult = manifest.result;
                    const reference = execution.result.datasets.find(dataset => dataset.name === genericResult.dataset);
                    const temporaryDataset = reference ? temporaryOutput.snapshot()[reference.datasetId] : undefined;
                    const providers = (execution as { datasetProviders?: Record<string, AnalysisPluginV1DatasetProvider> }).datasetProviders;
                    const providerDataset = reference ? providers?.[reference.datasetId] : undefined;
                    const outputColumns = new Set(
                        (providerDataset?.definition.columns || temporaryDataset?.definition.columns || []).map(column => column.key),
                    );
                    const missingColumns = genericResult.columns
                        .map(column => column.key)
                        .filter(key => !outputColumns.has(key));
                    if (missingColumns.length > 0) {
                        throw new Error(`generic 结果列未由输出数据集声明：${missingColumns.join(', ')}`);
                    }
                }
                report.dryRuns.push({ id: test.id, kind: test.kind, success: true, durationMs: Date.now() - startedAt });
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                report.dryRuns.push({ id: test.id, kind: test.kind, success: false, durationMs: Date.now() - startedAt, error: message });
                report.errors.push(`dry-run ${test.id} 失败：${message}`);
            } finally {
                await declarativeCleanup?.();
                await declarativeDb?.destroy();
                await temporaryOutput.discard();
            }
        }

        const cancelStartedAt = Date.now();
        const cancelOutput = createTemporaryOutputSdk(`dry-run-cancel-${randomUUID()}`);
        const cancelController = new AbortController();
        cancelController.abort(new Error('[CANCELLED] install dry-run cancellation probe'));
        let cancelDeclarativeDb: Knex | undefined;
        let cancelDeclarativeCleanup: (() => Promise<void>) | undefined;
        try {
            const probe = packageDefinition.tests[0];
            const params = resolveAnalysisPluginV1Params(manifest.params, probe.params);
            if (manifest.execution?.mode === 'declarative-query') {
                cancelDeclarativeDb = await createDeclarativeFixtureDatabase(packageDefinition, probe.fixtures);
                const result = await runDeclarativeAnalysisPluginV1Query({
                    caseKnex: cancelDeclarativeDb,
                    executionId: `dry-run-cancel-${randomUUID()}`,
                    packageDefinition,
                    resultArtifact: resultArtifact!,
                    selection: probe.selection,
                    params: params.values,
                    signal: cancelController.signal,
                    ignoreSelectionScope: true,
                });
                cancelDeclarativeCleanup = result.cleanup;
            } else {
                await executeAnalysisPluginV1(
                    packageDefinition.files['algorithm.js'] || '',
                    { params: params.values, selection: probe.selection },
                    {
                        capabilities: manifest.capabilities.data,
                        budget: validationBudget,
                        data: createSyntheticFixtureDataSdk(probe.fixtures),
                        output: cancelOutput,
                        signal: cancelController.signal,
                    },
                );
            }
            throw new Error('取消探针未中断算法执行');
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            const success = /cancelled|取消/i.test(message);
            report.dryRuns.push({
                id: 'cancellation_probe',
                kind: 'cancel',
                success,
                durationMs: Date.now() - cancelStartedAt,
                ...(success ? {} : { error: message }),
            });
            if (!success) report.errors.push(`取消 dry-run 失败：${message}`);
        } finally {
            await cancelDeclarativeCleanup?.();
            await cancelDeclarativeDb?.destroy();
            await cancelOutput.discard();
        }

        report.valid = report.errors.length === 0 && report.dryRuns.every(result => result.success);
        return { report, packageDefinition, resultArtifact };
    }

    private loadInstalledRecords(): void {
        for (const fileName of fs.readdirSync(this.rootDir)) {
            if (!fileName.endsWith('.installed.json')) continue;
            try {
                const record = JSON.parse(fs.readFileSync(path.join(this.rootDir, fileName), 'utf8')) as InstalledAnalysisPluginV1Record;
                if (record.schemaVersion !== INSTALLED_RECORD_SCHEMA || record.source !== 'user' || !record.resultArtifact) continue;
                const parsed = parseAnalysisPluginV1Package(record.packageDefinition);
                if (!parsed.success || !parsed.packageDefinition) continue;
                if (new Set(this.systemPluginIds()).has(parsed.packageDefinition.manifest.id)) continue;
                record.packageDefinition = parsed.packageDefinition;
                this.installed.set(parsed.packageDefinition.manifest.id, record);
            } catch {
                // Invalid records are ignored and left untouched for manual recovery.
            }
        }
    }

    private writeRecordAtomically(record: InstalledAnalysisPluginV1Record): void {
        const targetPath = this.recordPath(record.packageDefinition.manifest.id);
        const temporaryPath = `${targetPath}.${randomUUID()}.tmp`;
        try {
            fs.writeFileSync(temporaryPath, JSON.stringify(record), { encoding: 'utf8', flag: 'wx' });
            fs.renameSync(temporaryPath, targetPath);
        } finally {
            if (fs.existsSync(temporaryPath)) fs.rmSync(temporaryPath, { force: true });
        }
    }

    private recordPath(pluginId: string): string {
        const targetPath = path.resolve(this.rootDir, `${pluginId}.installed.json`);
        const relative = path.relative(this.rootDir, targetPath);
        if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
            throw new Error('算法安装路径无效');
        }
        return targetPath;
    }
}
