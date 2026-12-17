/**
 * @file SchemaConstants.ts
 * @description 定义数据库表名和字段名的显示名称映射，以及内部系统表列表。
 */

export const TABLE_DISPLAY_NAMES: Record<string, string> = {
    'cases': '案件',
    'personal_info': '个人信息',
    'bank_data': '银行流水',
    'bank_transactions': '银行流水',
    'call_records': '通话记录',
    'profile_entities': '人物档案',
    'profile_relationships': '关系图谱',
    'profile_timeline': '时间线',
    'import_logs': '导入日志',
    'analyzer_profiles': '分析配置',
    'global_configs': '全局配置',
    'ai_prompt_templates': 'AI模板',
    'logistics_data': '物流数据',
    'social_data': '社交数据',
    'transaction_records': '交易记录'
};

export const FIELD_DISPLAY_NAMES: Record<string, string> = {
    // 通用
    'id': 'ID',
    'case_id': '案件ID',
    'created_at': '创建时间',
    'updated_at': '更新时间',
    'row_hash': '数据指纹',
    'extra_data': '扩展数据(JSON)',
    'remarks': '备注',
    'summary': '摘要',

    // 银行流水
    'transaction_time': '交易时间',
    'account_number': '本方账号',
    'account_name': '本方户名',
    'counterparty_account': '对方账号',
    'counterparty_name': '对方户名',
    'opponent_name': '对方户名',
    'opponent_account': '对方账号',
    'transaction_amount': '交易金额(原始)',
    'amount': '交易金额',
    'balance': '余额',
    'balance_after': '交易后余额',
    'transaction_type': '交易类型',
    'debit_credit_flag': '借贷标识',
    'bank_name': '银行名称',
    'transaction_branch_name': '交易网点',
    'customer_name': '客户姓名',
    'card_number': '卡号',

    // 通话记录
    'user_number': '本方号码',
    'phone_number': '本方号码', // 遗留字段
    'phone': '本方号码',
    'opp_user_number': '对方号码',
    'other_number': '对方号码',
    'start_time': '通话时间',
    'call_time': '通话时间',
    'duration': '通话时长(秒)',
    'call_type': '通话类型',
    'user_name': '机主姓名',
    'lac_id': '基站LAC',
    'cell_id': '基站CI',
    'location': '归属地/基站位置'
};

export const INTERNAL_TABLES = [
    'sys_schemas',
    'sqlite_sequence',
    'knex_migrations',
    'knex_migrations_lock',
    'fts_data_index',
    'fts_data_index_data',
    'fts_data_index_idx',
    'fts_data_index_docsize',
    'fts_data_index_config'
];
