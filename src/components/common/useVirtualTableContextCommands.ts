import { toRaw, type ComputedRef, type Ref } from 'vue'
import { ElMessage } from 'element-plus'

import type { ColumnDef } from '@/composables/useColumnResize'
import { copyVirtualTableCell, copyVirtualTableRows } from './virtualDataTableClipboard'
import {
  buildAddressQueryAction,
  buildCounterpartyLocateAction,
  buildOwnAccountLocateAction,
  buildSelectedRowsAction,
  buildSuspectedRelatedAction,
  clonePlain,
  getContextRowId
} from './virtualDataTableContextUtils'
import { showVirtualTableSourceFileInfo } from './virtualDataTableSourceFileInfo'
import type { VirtualTableContextMenuOptions } from './useVirtualTableContextMenu'

interface UseVirtualTableContextCommandsOptions {
  options: VirtualTableContextMenuOptions
  currentRowId: Ref<string | number>
  currentRowData: Ref<any>
  currentColumn: Ref<ColumnDef | null>
  currentCellValue: Ref<any>
  currentCellInfo: ComputedRef<{ key: string; label: string; value: any }>
  canUseMarking: ComputedRef<boolean>
  showBankContextActions: ComputedRef<boolean>
  getActiveContextRows: () => any[]
  getCopyColumns: () => ColumnDef[]
  setMark: (rowId: string | number, color: string) => unknown | Promise<unknown>
  closeContextMenu: () => void
}

export function useVirtualTableContextCommands({
  options,
  currentRowId,
  currentRowData,
  currentColumn,
  currentCellValue,
  currentCellInfo,
  canUseMarking,
  showBankContextActions,
  getActiveContextRows,
  getCopyColumns,
  setMark,
  closeContextMenu
}: UseVirtualTableContextCommandsOptions) {
  const emitContextCommand = (command: string) => {
    options.emitContextCommand({
      command,
      row: clonePlain(toRaw(currentRowData.value)),
      rows: clonePlain(toRaw(getActiveContextRows())),
      cell: clonePlain(toRaw(currentCellInfo.value)),
      column: clonePlain(toRaw(currentColumn.value))
    })
  }

  const handleMarkSelect = async (color: string) => {
    if (!canUseMarking.value) {
      ElMessage.warning('当前表格未配置标记能力')
      return
    }
    if (currentRowId.value) {
      await setMark(currentRowId.value, color)
    }
  }

  const openBankDetailTab = (command: string, action: Record<string, any>) => {
    const caseId = options.caseId.value
    if (options.tableName.value !== 'bank' && !showBankContextActions.value) {
      emitContextCommand(command)
      ElMessage.warning('当前表格未配置流水明细打开方式')
      return
    }

    if (!options.openTab || !caseId) {
      emitContextCommand(command)
      ElMessage.warning('当前环境无法打开新的流水标签页')
      return
    }

    options.openTab('bank-transaction-detail', {
      tabId: `bank-detail-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: action.title,
      caseId,
      filters: clonePlain(action.filters || {}),
      globalSearch: action.globalSearch || '',
      locateQuery: action.locateQuery || '',
      highlightId: action.highlightId ?? '',
      focusFirstResult: Boolean(action.focusFirstResult),
      focusRow: clonePlain(action.focusRow || currentRowData.value || {})
    })
  }

  const handleContextCommand = async (command: string) => {
    try {
      const rows = getActiveContextRows()
      switch (command) {
        case 'clear-mark':
          await handleMarkSelect('')
          break
        case 'copy-cell':
          await copyVirtualTableCell(currentCellValue.value)
          break
        case 'copy-rows-excel':
          await copyVirtualTableRows({
            rows,
            columns: getCopyColumns(),
            includeHeader: true,
            successMessage: '已复制，可直接粘贴到 Excel',
            warnAllFiltered: options.allFilteredSelected.value
          })
          break
        case 'copy-rows':
          await copyVirtualTableRows({
            rows,
            columns: getCopyColumns(),
            includeHeader: false,
            successMessage: '已复制选中行'
          })
          break
        case 'address-query': {
          const action = buildAddressQueryAction(currentRowData.value)
          if (!action) {
            ElMessage.warning('当前流水缺少可关联查询的地址、网点或终端信息')
            return
          }
          openBankDetailTab(command, action)
          break
        }
        case 'locate-own-transaction': {
          const action = buildOwnAccountLocateAction(currentRowData.value, currentRowId.value)
          if (!action) {
            ElMessage.warning('当前流水缺少本方账号或卡号')
            return
          }
          openBankDetailTab(command, action)
          break
        }
        case 'locate-counterparty-transaction': {
          const action = buildCounterpartyLocateAction(currentRowData.value)
          if (!action) {
            ElMessage.warning('当前流水缺少对方账户信息')
            return
          }
          openBankDetailTab(command, action)
          break
        }
        case 'suspected-related-transactions': {
          const action = buildSuspectedRelatedAction(currentRowData.value, currentRowId.value)
          if (!action) {
            ElMessage.warning('当前流水缺少交易金额或交易日期，无法查询疑似关联流水')
            return
          }
          openBankDetailTab(command, action)
          break
        }
        case 'open-selected-rows': {
          const action = buildSelectedRowsAction(rows, getContextRowId)
          if (!action) {
            ElMessage.warning('选中行缺少可定位的流水 ID')
            return
          }
          openBankDetailTab(command, action)
          break
        }
        case 'show-source-file':
          await showVirtualTableSourceFileInfo(currentRowData.value, options.caseId.value)
          break
        default:
          emitContextCommand(command)
      }
    } catch (error: any) {
      ElMessage.error(error?.message || '执行右键菜单操作失败')
    } finally {
      closeContextMenu()
    }
  }

  return {
    handleMarkSelect,
    handleContextCommand
  }
}
