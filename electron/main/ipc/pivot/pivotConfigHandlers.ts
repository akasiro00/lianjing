import { ipcMain } from 'electron'
import type { PivotTableService } from '../../services/PivotTableService'
import type { SavePivotConfigRequest } from '../../types/pivot'
import { toPivotResponse } from './pivotResponse'

export function registerPivotConfigHandlers(pivotService: PivotTableService): void {
  ipcMain.handle('pivot:saveConfig', async (_, request: SavePivotConfigRequest) => {
    return toPivotResponse(() => pivotService.saveConfig(request))
  })

  ipcMain.handle('pivot:getConfigs', async (_, caseId: string) => {
    return toPivotResponse(() => pivotService.getConfigs(caseId))
  })

  ipcMain.handle('pivot:loadConfig', async (_, params: { caseId: string; configId: number | string }) => {
    return toPivotResponse(() => pivotService.loadConfig(params.caseId, params.configId))
  })

  ipcMain.handle('pivot:deleteConfig', async (_, params: { caseId: string; configId: number | string }) => {
    return toPivotResponse(() => pivotService.deleteConfig(params.caseId, params.configId))
  })
}
