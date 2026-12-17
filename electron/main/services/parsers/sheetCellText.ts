/**
 * @file sheetCellText.ts
 * @description SheetJS 读取 .xls/.xlsx 时，把数字单元格的显示文本改成完整数值。
 *
 * sheet_to_json(raw:false) 返回的是按单元格格式渲染的显示文本：
 * "General" 格式下 16 位以上的整数显示成 "6.22202E+15"，"#,##0" 格式下 1234.56 显示成 "1,235"。
 * 卡号被截断会把不同账户合并成一个，金额丢失分位会直接改变统计结果。
 * 这里在 sheet_to_json 之前改写数字单元格的显示文本（cell.w），日期、补零、百分比格式保留原显示文本。
 *
 * 读取工作簿时必须传 cellNF: true，否则拿不到单元格格式（cell.z），无法区分日期。
 */
import * as XLSX from 'xlsx';

function keepsFormattedText(format: string | undefined): boolean {
    if (!format || format === 'General') return false;
    if (XLSX.SSF.is_date(format)) return true;
    // 补零格式（如 "000000"）用于账号、代码，必须保留前导零
    if (/^0+$/.test(format)) return true;
    if (format.includes('%')) return true;
    return false;
}

function plainNumberText(value: number): string {
    if (Number.isInteger(value) && Math.abs(value) < 1e21) {
        // 整数一律按十进制完整输出（不用科学计数法）
        return value.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 0 });
    }
    return String(value);
}

export function useFullNumberText(sheet: XLSX.WorkSheet | undefined): void {
    if (!sheet) return;
    for (const address of Object.keys(sheet)) {
        if (address.startsWith('!')) continue;
        const cell = sheet[address] as XLSX.CellObject | undefined;
        if (!cell || cell.t !== 'n' || typeof cell.v !== 'number' || !Number.isFinite(cell.v)) continue;
        if (keepsFormattedText(typeof cell.z === 'string' ? cell.z : undefined)) continue;
        cell.w = plainNumberText(cell.v);
    }
}
