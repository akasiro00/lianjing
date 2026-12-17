import { BrowserWindow, app, dialog, ipcMain } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { handleIpc } from '../../utils/ipcHelper';

export function registerAnalysisReportExportHandlers(): void {
    ipcMain.handle('analysis:export-pdf', handleIpc(async (event, { htmlContent, defaultFilename }) => {
        let printWindow: BrowserWindow | null = null;
        let tempHtmlPath: string | null = null;
        try {
            const result: any = await dialog.showSaveDialog({
                title: '保存分析报告',
                defaultPath: defaultFilename || 'Analysis_Report.pdf',
                filters: [{ name: 'PDF Document', extensions: ['pdf'] }]
            });

            const filePath = result.filePath || result;
            const canceled = result.canceled;

            if (canceled || !filePath) {
                throw new Error('已取消导出');
            }

            printWindow = new BrowserWindow({
                show: false,
                width: 1200,
                height: 1600,
                webPreferences: {
                    nodeIntegration: false,
                    contextIsolation: true,
                    // 渲染的是含案件数据的 HTML，与主窗口保持同级的进程沙箱
                    sandbox: true,
                    // 报告是静态 HTML（图表已内嵌为图片），不需要脚本；关闭后即使报告内容未转义也无法执行注入脚本
                    javascript: false,
                }
            });

            // 经临时文件加载：data URL 受 Chromium 的 URL 长度上限约束，
            // 含内嵌 base64 图表的大报告会加载失败
            tempHtmlPath = path.join(
                app.getPath('temp'),
                `sjfx-report-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.html`,
            );
            await fs.promises.writeFile(tempHtmlPath, String(htmlContent || ''), 'utf8');
            await printWindow.loadFile(tempHtmlPath);

            const pdfData = await printWindow.webContents.printToPDF({
                printBackground: true,
                pageSize: 'A4',
                landscape: false,
                margins: {
                    top: 1,
                    bottom: 1,
                    left: 1,
                    right: 1
                }
            });

            await fs.promises.writeFile(filePath, pdfData);

            return { success: true, path: filePath };
        } finally {
            if (printWindow) {
                printWindow.close();
                printWindow = null;
            }
            if (tempHtmlPath) {
                await fs.promises.unlink(tempHtmlPath).catch(() => undefined);
            }
        }
    }));
}
