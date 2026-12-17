import { ipcMain } from 'electron';
import fs from 'fs/promises';
import { assertAuthorizedPath } from './fileAuthorization';

const MAX_TEXT_FILE_BYTES = 10 * 1024 * 1024;

export function registerFileTextHandlers(): void {
    ipcMain.handle('read-text-file', async (event, filePath) => {
        if (filePath === 'DUMMY_CHECK') return '';

        const safePath = assertAuthorizedPath(filePath, 'read');
        const stat = await fs.stat(safePath);
        if (stat.size > MAX_TEXT_FILE_BYTES) {
            throw new Error('文本文件过大，拒绝直接读取');
        }

        return await fs.readFile(safePath, 'utf8');
    });

    ipcMain.handle('write-text-file', async (event, { filePath, content }) => {
        const safePath = assertAuthorizedPath(filePath, 'write');
        await fs.writeFile(safePath, content, 'utf8');
        return { success: true };
    });
}
