import type { ColumnDef } from '@/composables/useColumnResize'
import { getFieldLabel } from '@/utils/fields'

export function createMoneyFlowDetailColumns(): ColumnDef[] {
  return [
    { key: 'account_name', label: getFieldLabel(null, 'account_name'), width: 120, sortable: true },
    { key: 'id_card', label: getFieldLabel(null, 'id_card'), width: 180, sortable: true },
    { key: 'account', label: getFieldLabel(null, 'account'), width: 180, sortable: true },
    { key: 'card_number', label: getFieldLabel(null, 'card_number'), width: 180, sortable: true },
    { key: 'transaction_time', label: getFieldLabel(null, 'transaction_time'), width: 180, sortable: true },
    { key: 'debit_credit_flag', label: getFieldLabel(null, 'debit_credit_flag'), width: 100, sortable: true },
    { key: 'amount', label: getFieldLabel(null, 'amount'), width: 120, sortable: true },
    { key: 'balance', label: getFieldLabel(null, 'balance'), width: 120, sortable: true },
    { key: 'opponent_name', label: getFieldLabel(null, 'opponent_name'), width: 150, sortable: true },
    { key: 'opponent_account', label: getFieldLabel(null, 'opponent_account'), width: 220, sortable: true },
    { key: 'opponent_card_number', label: getFieldLabel(null, 'opponent_card_number'), width: 180, sortable: true },
    { key: 'summary', label: getFieldLabel(null, 'summary'), width: 150, sortable: true },
    { key: 'remark', label: getFieldLabel(null, 'remark'), width: 150, sortable: true },
    { key: 'opponent_bank', label: getFieldLabel(null, 'opponent_bank'), width: 150, sortable: true, visible: false },
    { key: 'opponent_id_card', label: getFieldLabel(null, 'opponent_id_card'), width: 180, sortable: true, visible: false },
    { key: 'bank_name', label: getFieldLabel(null, 'bank_name'), width: 150, sortable: true, visible: false },
    { key: 'merchant', label: getFieldLabel(null, 'merchant'), width: 150, sortable: true, visible: false },
    { key: 'ip_address', label: getFieldLabel(null, 'ip_address'), width: 120, sortable: true, visible: false },
    { key: 'mac_address', label: getFieldLabel(null, 'mac_address'), width: 150, sortable: true, visible: false },
    { key: 'serial_number', label: getFieldLabel(null, 'serial_number'), width: 180, sortable: true, visible: false },
  ]
}
