import fs from 'fs';
import path from 'path';
import * as XLSX from 'xlsx';
import AdmZip from 'adm-zip';
import { inferImportFileExtension } from '../../importFileFormat';
import { useFullNumberText } from '../sheetCellText';
import type { BankStatementSheetSnapshot } from './types';
import type { ImportAdapterAiPromptResult } from '../../../../common/types';

const MAX_XLSX_ARCHIVE_ENTRIES = 4_096;
const MAX_XLSX_UNCOMPRESSED_BYTES = 200 * 1024 * 1024;
const MAX_XLSX_ENTRY_BYTES = 100 * 1024 * 1024;

export type SnapshotProfile = 'sample' | 'import' | 'probe';

interface SnapshotLimits {
    maxBytes: number;
    maxRowsPerSheet: number;
    maxSheets: number;
    maxColumnsPerSheet: number;
    maxCells: number;
    fileLabel: string;
    oversizeHint: string;
    /** 超行数时截断读取而非抛错（探测档位专用：只需表头与上下文行即可判定适配器匹配） */
    truncateRows?: boolean;
}

/** 样本档位：适配器验证/AI 提示词场景，保持小体量快速失败 */
const SAMPLE_LIMITS: SnapshotLimits = {
    maxBytes: 50 * 1024 * 1024,
    maxRowsPerSheet: 20_000,
    maxSheets: 64,
    maxColumnsPerSheet: 512,
    maxCells: 2_000_000,
    fileLabel: '样本文件',
    oversizeHint: '请提供结构相同的较小样本',
};

/**
 * 导入档位：正式导入不能沿用样本上限（真实调证流水远超 2 万行）。
 * 工作簿适配器当前需整簿载入内存，上限用于兜底防止内存失控；
 * 超限时给出可操作的提示而不是"请提供较小样本"这种样本语境的报错。
 */
const IMPORT_LIMITS: SnapshotLimits = {
    maxBytes: 100 * 1024 * 1024,
    maxRowsPerSheet: 200_000,
    maxSheets: 64,
    maxColumnsPerSheet: 512,
    maxCells: 10_000_000,
    fileLabel: '导入文件',
    oversizeHint: '工作簿适配器需整簿载入，请拆分文件后分次导入，或不选适配器改用标准 Excel 导入',
};

/**
 * 探测档位：只读每 Sheet 前 100 行判断是否命中 v2 适配器。
 * 未命中的普通银行文件从此不必为"可能存在的适配器"支付整簿解析成本
 */
const PROBE_LIMITS: SnapshotLimits = {
    maxBytes: 100 * 1024 * 1024,
    maxRowsPerSheet: 100,
    maxSheets: 64,
    maxColumnsPerSheet: 512,
    maxCells: 1_000_000,
    fileLabel: '导入文件',
    oversizeHint: '工作簿适配器需整簿载入，请拆分文件后分次导入，或不选适配器改用标准 Excel 导入',
    truncateRows: true,
};

export type AdapterSampleFileType = 'xlsx' | 'xls' | 'csv';

export function getAdapterSampleFileType(filePath: string): AdapterSampleFileType {
    const extension = inferImportFileExtension(filePath).replace(/^\./, '');
    if (extension !== 'xlsx' && extension !== 'xls' && extension !== 'csv') {
        throw new Error(`适配器样本仅支持 Excel/CSV，当前格式为 ${extension || path.extname(filePath) || '未知'}`);
    }
    return extension;
}

function validateXlsxArchive(filePath: string): void {
    const entries = new AdmZip(filePath).getEntries();
    if (entries.length > MAX_XLSX_ARCHIVE_ENTRIES) {
        throw new Error(`XLSX 压缩包条目数量不能超过 ${MAX_XLSX_ARCHIVE_ENTRIES}`);
    }

    let totalSize = 0;
    for (const entry of entries) {
        if (entry.header.size > MAX_XLSX_ENTRY_BYTES) {
            throw new Error(`XLSX 内部文件“${entry.entryName}”解压后超过 100MB`);
        }
        totalSize += entry.header.size;
        if (totalSize > MAX_XLSX_UNCOMPRESSED_BYTES) {
            throw new Error('XLSX 解压后总大小不能超过 200MB');
        }
    }
}

export function readBankStatementSampleSnapshots(
    filePath: string,
    options: { profile?: SnapshotProfile } = {},
): BankStatementSheetSnapshot[] {
    const limits = options.profile === 'import'
        ? IMPORT_LIMITS
        : options.profile === 'probe' ? PROBE_LIMITS : SAMPLE_LIMITS;
    if (!fs.existsSync(filePath)) {
        throw new Error(`${limits.fileLabel}不存在`);
    }
    if (fs.statSync(filePath).size > limits.maxBytes) {
        throw new Error(`${limits.fileLabel}不能超过 ${Math.floor(limits.maxBytes / 1024 / 1024)}MB，${limits.oversizeHint}`);
    }

    const fileType = getAdapterSampleFileType(filePath);
    if (fileType === 'xlsx') validateXlsxArchive(filePath);
    const workbook = XLSX.readFile(filePath, {
        raw: false,
        cellNF: true,
        sheetRows: limits.maxRowsPerSheet + 1,
    });
    if (workbook.SheetNames.length > limits.maxSheets) {
        throw new Error(`工作簿 Sheet 数量不能超过 ${limits.maxSheets}`);
    }

    let totalCells = 0;
    return workbook.SheetNames.map(sheetName => {
        const sheet = workbook.Sheets[sheetName];
        const fullRangeRef = sheet?.['!fullref'] || sheet?.['!ref'];
        const range = fullRangeRef ? XLSX.utils.decode_range(fullRangeRef) : null;
        const rowCount = range ? range.e.r - range.s.r + 1 : 0;
        const columnCount = range ? range.e.c - range.s.c + 1 : 0;
        if (rowCount > limits.maxRowsPerSheet && !limits.truncateRows) {
            throw new Error(`Sheet“${sheetName}”超过 ${limits.maxRowsPerSheet} 行，${limits.oversizeHint}`);
        }
        if (columnCount > limits.maxColumnsPerSheet) {
            throw new Error(`Sheet“${sheetName}”超过 ${limits.maxColumnsPerSheet} 列，请精简列数`);
        }
        totalCells += Math.min(rowCount, limits.maxRowsPerSheet) * columnCount;
        if (totalCells > limits.maxCells) {
            throw new Error(`工作簿单元格数量超过安全上限 ${limits.maxCells}，${limits.oversizeHint}`);
        }

        // 数字单元格改用完整数值作为文本（卡号不变成科学计数法，金额不丢分位）
        useFullNumberText(sheet);
        const matrix = XLSX.utils.sheet_to_json(sheet, {
            header: 1,
            raw: false,
            defval: '',
        }) as unknown[][];

        return {
            filePath,
            fileName: path.basename(filePath),
            sheetName,
            rows: matrix.map((values, index) => ({ number: index + 1, values })),
        };
    });
}

const STRUCTURAL_LABEL_PATTERN = /^(?:序号|交易(?:日期|时间|时间戳|金额|余额|摘要|渠道|机构(?:名称)?|类型|状态|流水号)|工作日期|流水号|摘要|金额|发生额|余额|账户余额|渠道|账号(?:\/卡号)?|账户(?:名称|状态)?|卡号|子账号|户名|姓名|客户名称|证件(?:号码|号|类型)?|身份证号|开户机构(?:号|名称)?|机构(?:号|名称)?|银行|网点(?:号|名称)?|产品(?:名称)?|状态|利率|币种|对方(?:户名|姓名|账号|卡号|行名)|对手(?:户名|账号|行名)|操作员|借贷(?:标志|方向)?|收支(?:方向)?|收入|支出|备注|是否代理人)$/;
const GENERIC_TITLE_PATTERN = /^(?:[\u4e00-\u9fa5]{0,12}(?:银行|信用社))?(?:账户|银行卡)?(?:交易|流水)(?:明细|清单|列表|查询结果)$/;
const ACCOUNT_LABEL_PATTERN = /账号|账户|卡号|流水号|序列号|订单号/;
const NAME_LABEL_PATTERN = /户名|姓名|客户名称|对方名称|对方户名/;
const ID_LABEL_PATTERN = /证件|身份证/;
const PHONE_LABEL_PATTERN = /手机|电话|联系方式/;

function sanitizeValue(value: unknown, previousLabel = ''): string {
    const text = String(value ?? '').trim();
    if (!text) return '';

    if (ID_LABEL_PATTERN.test(previousLabel)) return '<ID_CARD>';
    if (PHONE_LABEL_PATTERN.test(previousLabel)) return '<PHONE>';
    if (NAME_LABEL_PATTERN.test(previousLabel)) return '<NAME>';
    if (ACCOUNT_LABEL_PATTERN.test(previousLabel)) return '<ACCOUNT_OR_SERIAL>';
    if (/\b\d{17}[\dXx]\b/.test(text)) return '<ID_CARD>';
    if (/^1\d{10}$/.test(text)) return '<PHONE>';
    if (/^\d{8,32}$/.test(text)) return '<ACCOUNT_OR_SERIAL>';
    if (/^[+-]?\d[\d,]*\.\d+$/.test(text)) {
        if (text.startsWith('-')) return '<AMOUNT_NEGATIVE>';
        if (text.startsWith('+')) return '<AMOUNT_POSITIVE>';
        return '<AMOUNT>';
    }
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(text)) return '<DATETIME>';
    if (STRUCTURAL_LABEL_PATTERN.test(text) || GENERIC_TITLE_PATTERN.test(text)) return text.slice(0, 120);
    if (/^\d+$/.test(text)) return '<NUMBER>';
    return '<TEXT>';
}

function sanitizeSheetName(sheetName: string | undefined, index: number): string {
    const name = String(sheetName || '').trim();
    if (/^sheet\d*$/i.test(name) || /^(交易明细|流水|开户信息)$/.test(name)) return name;
    return `Sheet${index + 1}`;
}

export function buildSanitizedAdapterSampleSummary(
    filePath: string,
): ImportAdapterAiPromptResult['summary'] {
    const snapshots = readBankStatementSampleSnapshots(filePath);
    return {
        fileType: getAdapterSampleFileType(filePath),
        sheetCount: snapshots.length,
        sheets: snapshots.map((snapshot, sheetIndex) => ({
            sheetName: sanitizeSheetName(snapshot.sheetName, sheetIndex),
            sampleMatrix: snapshot.rows.slice(0, 20).map(row => row.values.slice(0, 30).map((value, cellIndex) => (
                sanitizeValue(value, String(row.values[cellIndex - 1] ?? ''))
            ))),
        })),
    };
}
