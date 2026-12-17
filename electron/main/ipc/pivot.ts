/**
 * @file pivot.ts
 * @description Pivot IPC registration entry.
 */

import { container } from '../di/container'
import { TYPES } from '../di/types'
import type { PivotTableService } from '../services/PivotTableService'
import { registerPivotConfigHandlers } from './pivot/pivotConfigHandlers'
import { registerPivotDataHandlers } from './pivot/pivotDataHandlers'
import { registerPivotGenerationHandlers } from './pivot/pivotGenerationHandlers'
import { registerPivotTaskHandlers } from './pivot/pivotTaskHandlers'

export function registerPivotIpc(): void {
  const pivotService = container.get<PivotTableService>(TYPES.PivotTableService)

  registerPivotGenerationHandlers(pivotService)
  registerPivotTaskHandlers()
  registerPivotDataHandlers(pivotService)
  registerPivotConfigHandlers(pivotService)
}
