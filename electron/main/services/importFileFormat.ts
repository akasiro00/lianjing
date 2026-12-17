import fs from 'fs';
import path from 'path';

export type ImportFileExtension = '.xlsx' | '.xls' | '.csv' | '.txt' | '.json';

const SUPPORTED_EXTENSIONS = new Set<ImportFileExtension>(['.xlsx', '.xls', '.csv', '.txt', '.json']);
const MAX_SIGNATURE_BYTES = 8192;

function isZipSignature(buffer: Buffer): boolean {
    if (buffer.length < 4) return false;
    if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) return false;

    return (
        (buffer[2] === 0x03 && buffer[3] === 0x04)
        || (buffer[2] === 0x05 && buffer[3] === 0x06)
        || (buffer[2] === 0x07 && buffer[3] === 0x08)
    );
}

function isOleSignature(buffer: Buffer): boolean {
    const oleSignature = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
    return buffer.length >= oleSignature.length
        && oleSignature.every((byte, index) => buffer[index] === byte);
}

function looksLikeText(buffer: Buffer): boolean {
    if (buffer.length === 0) return true;

    const sampleLength = Math.min(buffer.length, MAX_SIGNATURE_BYTES);
    let controlCount = 0;

    for (let i = 0; i < sampleLength; i++) {
        const byte = buffer[i];
        if (byte === 0x00) return false;
        if (byte < 0x09 || (byte > 0x0d && byte < 0x20)) {
            controlCount++;
        }
    }

    return controlCount / sampleLength < 0.05;
}

function inferTextExtension(buffer: Buffer): ImportFileExtension {
    const text = buffer.toString('utf8').replace(/^\uFEFF/, '').trimStart();
    if (text.startsWith('{') || text.startsWith('[')) return '.json';
    return '.csv';
}

export function inferImportFileExtension(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase() as ImportFileExtension;
    if (SUPPORTED_EXTENSIONS.has(ext)) return ext;

    const fd = fs.openSync(filePath, 'r');
    try {
        const buffer = Buffer.alloc(MAX_SIGNATURE_BYTES);
        const bytesRead = fs.readSync(fd, buffer, 0, buffer.length, 0);
        const signature = buffer.subarray(0, bytesRead);

        if (isZipSignature(signature)) return '.xlsx';
        if (isOleSignature(signature)) return '.xls';
        if (looksLikeText(signature)) return inferTextExtension(signature);

        return ext || '';
    } finally {
        fs.closeSync(fd);
    }
}

export function isSupportedImportExtension(ext: string): ext is ImportFileExtension {
    return SUPPORTED_EXTENSIONS.has(ext.toLowerCase() as ImportFileExtension);
}
