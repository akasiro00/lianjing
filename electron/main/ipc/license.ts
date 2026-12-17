/**
 * @file license.ts
 * @description 许可证 IPC 处理器
 * @author xq
 * @date 2025-01-16 13:30:00
 */
import { ipcMain } from 'electron';
import LicenseService from '../services/LicenseService';

// 获取机器码
ipcMain.handle('license:get-machine-id', async () => {
    return LicenseService.getMachineId();
});

// 激活许可证
ipcMain.handle('license:activate', async (_event, key: string) => {
    return LicenseService.activate(key);
});

ipcMain.handle('license:create-application', async (_event, input) => {
    return LicenseService.createApplicationDocument(input);
});

ipcMain.handle('license:activate-document', async (_event, content: string) => {
    return LicenseService.activateDocument(content);
});

// 检查许可证状态
ipcMain.handle('license:check', async () => {
    return LicenseService.validate();
});
