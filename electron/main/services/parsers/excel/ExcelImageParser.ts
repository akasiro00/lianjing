import fs from 'fs';
import path from 'path';
import type { Knex } from 'knex';
import ExcelJS from 'exceljs';
import { getContainer, getTypes } from '../../../di/lazyContainer';
import { getProjectRoot } from '../../../database/knex';
import * as logger from '../../../utils/logger';
import { ImportOptions, ImportResult } from '../../ImportTypes';
import { DataConfigService } from '../../DataConfigService';
import { DataMapper } from '../../processors/DataMapper';
import { BatchIngestor } from '../../processors/BatchIngestor';

interface ImageParseContext {
    typeConfig: any;
    configLabels: Set<string>;
    aliases: Map<string, string>;
    imageDir: string;
    internalPath: string;
    caseId: number | string | undefined;
}

function buildConfigContext(typeConfig: any): Pick<ImageParseContext, 'configLabels' | 'aliases'> {
    const configLabels = new Set<string>(typeConfig?.fields?.map((field: any) => field.label) || []);
    const aliases = new Map<string, string>();

    typeConfig?.fields?.forEach((field: any) => {
        Object.values(field.aliases || []).forEach((alias: any) => aliases.set(alias, field.label));
        aliases.set(field.label, field.label);
        aliases.set(field.key, field.label);
    });

    return { configLabels, aliases };
}

function collectSheetImages(workbook: ExcelJS.Workbook, worksheet: ExcelJS.Worksheet): any[] {
    const validImages: any[] = [];

    worksheet.getImages().forEach((img: any) => {
        if (img.range.tl.nativeCol <= 2) {
            const media = workbook.model.media.find((item: any) => item.index === img.imageId);
            if (media) {
                validImages.push({ buffer: media.buffer, ext: media.extension, range: img.range });
            }
        }
    });

    return validImages;
}

function writePhoto(ctx: ImageParseContext, image: any): string {
    const ext = image.ext || 'png';
    const filename = `photo_${ctx.caseId}_${Date.now()}_${Math.floor(Math.random() * 1000)}.${ext}`;
    const fullPath = path.join(ctx.imageDir, filename);
    fs.writeFileSync(fullPath, image.buffer);
    return path.posix.join(ctx.internalPath, filename);
}

function detectWorksheetOrientation(worksheet: ExcelJS.Worksheet, ctx: ImageParseContext): {
    isTable: boolean;
    headers: Record<string, string>;
    detectedKeyColIndex: number;
    horizontalMatchCount: number;
    verticalMatchCount: number;
} {
    const bufferedRows: ExcelJS.Row[] = [];
    worksheet.eachRow((row, rowNumber) => {
        if (rowNumber <= 10) {
            bufferedRows.push(row);
        }
    });

    let horizontalMatchCount = 0;
    const headers: Record<string, string> = {};

    if (bufferedRows.length > 0) {
        bufferedRows[0].eachCell((cell, colIdx) => {
            const value = cell.value;
            const text = value ? value.toString().trim() : '';
            if (text && (ctx.configLabels.has(text) || ctx.aliases.has(text))) {
                horizontalMatchCount++;
            }
            if (value) {
                headers[colIdx] = value.toString().trim().replace(/[:：]$/, '');
            }
        });
    }

    let detectedKeyColIndex = 1;
    let maxMatches = 0;
    for (let colIdx = 1; colIdx <= 6; colIdx++) {
        let matches = 0;
        bufferedRows.forEach(row => {
            const value = row.getCell(colIdx).value;
            if (value) {
                const text = value.toString().trim().replace(/[:：]$/, '');
                if (ctx.configLabels.has(text) || ctx.aliases.has(text)) {
                    matches++;
                }
            }
        });

        if (matches > maxMatches) {
            maxMatches = matches;
            detectedKeyColIndex = colIdx;
        }
    }

    const verticalMatchCount = maxMatches;
    return {
        headers,
        detectedKeyColIndex,
        horizontalMatchCount,
        verticalMatchCount,
        isTable: horizontalMatchCount >= 3 || (horizontalMatchCount >= 1 && verticalMatchCount < 3),
    };
}

function buildMappingFromHeaders(headers: Record<string, string>, typeConfig: any): Record<string, string> {
    const tableMapping: Record<string, string> = {};
    const headersMap = new Map<string, string>();
    Object.values(headers).forEach(header => headersMap.set(header, header));

    typeConfig?.fields?.forEach((field: any) => {
        if (headersMap.has(field.label)) {
            tableMapping[field.key] = field.label;
        } else if (headersMap.has(field.key)) {
            tableMapping[field.key] = field.key;
        } else if (field.aliases) {
            for (const alias of field.aliases) {
                if (headersMap.has(alias)) {
                    tableMapping[field.key] = alias;
                    break;
                }
            }
        }
    });

    return tableMapping;
}

function collectTableRows(
    worksheet: ExcelJS.Worksheet,
    validImages: any[],
    ctx: ImageParseContext,
    options: ImportOptions,
    skippedRows: any[],
): any[] {
    const headers = detectWorksheetOrientation(worksheet, ctx).headers;
    const tableMapping = buildMappingFromHeaders(headers, ctx.typeConfig);
    const rows: any[] = [];

    worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) {
            return;
        }

        const rowObj: any = {};
        let hasValue = false;
        row.eachCell((cell, colNumber) => {
            const header = headers[colNumber];
            if (header) {
                rowObj[header] = cell.value;
                hasValue = true;
            }
        });

        if (!hasValue) {
            return;
        }

        const mapped = DataMapper.mapRow(
            rowObj,
            tableMapping,
            options.customValues || {},
            ctx.typeConfig,
            skippedRows,
            options.columnSplits,
            options.debitCreditMappings,
        );
        if (!mapped) {
            return;
        }

        const rowImage = validImages.find(img => Math.floor(img.range.tl.nativeRow) === (rowNumber - 1));
        if (rowImage) {
            mapped.photo_path = writePhoto(ctx, rowImage);
        }
        rows.push(mapped);
    });

    return rows;
}

function buildFormMapping(transposedRow: any, typeConfig: any): Record<string, string> {
    const formMapping: Record<string, string> = {};
    typeConfig?.fields?.forEach((field: any) => {
        if (transposedRow[field.label] !== undefined) {
            formMapping[field.key] = field.label;
        } else if (transposedRow[field.key] !== undefined) {
            formMapping[field.key] = field.key;
        } else if (field.aliases) {
            for (const alias of field.aliases) {
                if (transposedRow[alias] !== undefined) {
                    formMapping[field.key] = alias;
                    break;
                }
            }
        }
    });
    return formMapping;
}

function collectFormRows(
    worksheet: ExcelJS.Worksheet,
    validImages: any[],
    ctx: ImageParseContext,
    options: ImportOptions,
    skippedRows: any[],
): any[] {
    let photoPath: string | null = null;
    if (validImages.length > 0) {
        photoPath = writePhoto(ctx, validImages[0]);
        logger.info(`[ExcelParser] Extracted photo to ${path.join(process.cwd(), photoPath)} (Stored as: ${photoPath})`);
    }

    const transposedRow: any = {};
    worksheet.eachRow((row, rowNumber) => {
        if (rowNumber > 100) {
            return;
        }

        row.eachCell((cell, colNumber) => {
            if (colNumber > 10) {
                return;
            }

            const value = cell.value;
            if (!value) {
                return;
            }

            const text = value.toString().replace(/\s+/g, '').replace(/[:：]$/, '');
            if (ctx.configLabels.has(text) || ctx.aliases.has(text)) {
                const valCell = row.getCell(colNumber + 1).value;
                transposedRow[text] = valCell;
                logger.info(`[ExcelParser] Found Field: ${text} = ${valCell}`);
            }
        });
    });

    logger.info(`[ExcelParser] Transposed Row Keys: ${Object.keys(transposedRow).join(', ')}`);

    const formMapping = buildFormMapping(transposedRow, ctx.typeConfig);
    logger.info(`[ExcelParser] Form Mapping Keys: ${Object.keys(formMapping).join(', ')}`);

    const mapped = DataMapper.mapRow(
        transposedRow,
        formMapping,
        options.customValues || {},
        ctx.typeConfig,
        skippedRows,
        options.columnSplits,
        options.debitCreditMappings,
    );
    if (!mapped) {
        logger.warn('[ExcelParser] DataMapper returned null for row. Check mapping.');
        return [];
    }

    if (photoPath) {
        mapped.photo_path = photoPath;
    }
    logger.info(`[ExcelParser] Mapped Personal Info with Photo: ${Boolean(photoPath)}`);
    return [mapped];
}

export async function parseExcelWithImages(
    trx: Knex.Transaction,
    tableName: string,
    options: ImportOptions,
): Promise<ImportResult> {
    logger.info('[ExcelParser] Using Full Workbook Mode for Image Extraction...');

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(options.sourceFile!);

    const internalPath = `resources/images/${options.caseId}`;
    let baseDir: string;
    try {
        baseDir = getProjectRoot();
    } catch {
        baseDir = process.cwd();
    }
    const imageDir = path.join(baseDir, internalPath);
    if (!fs.existsSync(imageDir)) {
        fs.mkdirSync(imageDir, { recursive: true });
    }

    const config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
    const typeConfig = config[options.dataType];
    const configContext = buildConfigContext(typeConfig);
    const parseContext: ImageParseContext = {
        ...configContext,
        typeConfig,
        imageDir,
        internalPath,
        caseId: options.caseId,
    };

    const skippedRows: any[] = options.skippedRows || [];
    const batch: any[] = [];
    let totalRows = 0;

    for (const worksheet of workbook.worksheets) {
        if (options.sheetName && worksheet.name !== options.sheetName) {
            continue;
        }

        logger.info(`[ExcelParser] Processing sheet: ${worksheet.name}`);

        const validImages = collectSheetImages(workbook, worksheet);
        const orientation = detectWorksheetOrientation(worksheet, parseContext);
        logger.info(
            `[ExcelParser] Orientation for ${worksheet.name}: Horizontal=${orientation.horizontalMatchCount}, Vertical=${orientation.verticalMatchCount} (KeyCol: ${orientation.detectedKeyColIndex})`,
        );

        const mappedRows = orientation.isTable
            ? collectTableRows(worksheet, validImages, parseContext, options, skippedRows)
            : collectFormRows(worksheet, validImages, parseContext, options, skippedRows);

        batch.push(...mappedRows);
        totalRows += mappedRows.length;
    }

    let totalImported = 0;
    let totalDuplicates = 0;
    const totalDuplicateDetails: any[] = [];

    if (batch.length > 0) {
        const { inserted, duplicates, duplicateDetails } = await BatchIngestor.insertBatch(
            trx,
            tableName,
            batch,
            options.dataType,
            typeConfig,
            { forceRowImport: options.forceRowImport, overwrite: options.overwrite },
        );
        totalImported += inserted;
        totalDuplicates += duplicates;
        if (duplicateDetails) {
            BatchIngestor.appendDuplicateSamples(totalDuplicateDetails, duplicateDetails);
        }
    }

    return {
        success: true,
        importedCount: totalImported,
        duplicateCount: totalDuplicates,
        totalCount: totalRows + skippedRows.length,
        skippedCount: skippedRows.length,
        validationErrors: skippedRows,
        duplicateDetails: totalDuplicateDetails,
    };
}
