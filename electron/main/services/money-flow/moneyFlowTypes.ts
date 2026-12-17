export interface MoneyFlowFilters {
    amount?: { op: string; value: number };
    opponent?: { mode: 'include' | 'exclude'; keywords: string[] };
}

export interface MoneyFlowTimelinePoint {
    date: string;
    amountIn: number;
    amountOut: number;
    countIn: number;
    countOut: number;
}

export const MONEY_FLOW_LIMIT_PER_NODE = 50;

export const MONEY_FLOW_DETAIL_FIELDS = [
    'id',
    'transaction_time',
    'amount',
    'debit_credit_flag',
    'opponent_name',
    'opponent_account',
    'opponent_card_number',
    'summary',
    'card_number',
    'account',
    'balance',
    'account_name',
    'id_card',
    'remark',
    'opponent_bank',
    'opponent_id_card',
    'bank_name',
    'merchant',
    'ip_address',
    'mac_address',
    'serial_number',
];
