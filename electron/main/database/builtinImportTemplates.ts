/**
 * @file builtinImportTemplates.ts
 * @description 系统内置银行流水导入模板定义与幂等初始化
 */

import type { Knex } from 'knex';

export interface BuiltinImportTemplateSeed {
    name: string;
    data_type: string;
    template_key: string;
    adapter_id: string;
    adapter_version: string;
    mappings: Record<string, string | string[]>;
    defaults: Record<string, unknown> | null;
    column_splits: unknown[] | null;
    debit_credit_mappings: Record<string, string> | null;
}

export const BUILTIN_SYSTEM_IMPORT_TEMPLATES: BuiltinImportTemplateSeed[] = [
    {
        name: '工商银行流水模板',
        data_type: 'bank',
        template_key: 'icbc_template',
        adapter_id: 'icbc_statement_adapter',
        adapter_version: '1.0.0',
        mappings: {
            account: '账号',
            card_number: '卡号',
            transaction_timestamp: '交易时间戳',
            transaction_time: '交易日期',
            amount: '发生额',
            balance: '余额',
            debit_credit_flag: '借贷标志',
            summary: '注释',
            opponent_account: '对方帐户',
            opponent_name: '对方户名',
            opponent_bank: '对方开户行名',
            service_interface: '服务界面',
            terminal_number: '终端号',
            event_number: '事件编号',
            trading_outlet: '交易网点号',
            teller_code: '柜员号',
            transaction_code: '交易代码',
            currency: '币种',
            transaction_type: '零售存取款摘要',
        },
        defaults: null,
        column_splits: null,
        debit_credit_mappings: null,
    },
    {
        name: '中国建设银行交易明细模板',
        data_type: 'bank',
        template_key: 'ccb_template',
        adapter_id: 'ccb_statement',
        adapter_version: '1.0.0',
        mappings: {
            account_name: '客户名称',
            account: '账号',
            card_number: '交易卡号',
            currency: '币种',
            transaction_time: ['交易日期', '交易时间'],
            sub_account: '活期存款账户明细号',
            summary: '摘要',
            debit_credit_flag: '借贷方向',
            amount: '交易金额',
            balance: '账户余额',
            teller_code: '柜员号',
            trading_outlet: '交易机构号',
            branch_name: '交易机构名称',
            opponent_account: '对方账号',
            opponent_name: '对方户名',
            opponent_bank: '对方行名',
            serial_number: '交易流水号',
            channel: '交易渠道',
            device_info: '自助设备编号',
            remark: '扩充备注',
            ip_address: 'IP地址',
            mac_address: 'MAC地址',
            event_number: '第三方订单号',
            subject_code: '商户号',
            merchant: '商户名称',
        },
        defaults: null,
        column_splits: null,
        debit_credit_mappings: null,
    },
    {
        name: '中国邮政储蓄银行流水模板',
        data_type: 'bank',
        template_key: 'psbc_statement_template',
        adapter_id: 'psbc_statement',
        adapter_version: '1.0.0',
        mappings: {
            account: ['账号/卡号', '账号'],
            card_number: '卡号',
            sub_account: '子账号',
            open_org_code: '开户机构号',
            open_org_name: '开户机构名称',
            account_name: '户名',
            id_card: '证件号码',
            account_status: '账户状态',
            balance: '账户余额',
            currency: '币种',
            transaction_type: '产品名称',
            sub_serial_number: '序号',
            transaction_time: '交易时间',
            serial_number: '流水号',
            summary: '摘要',
            amount: '交易金额',
            opponent_name: '对方户名/钱包昵称',
            opponent_account: '对方账号/钱包ID',
            opponent_bank: '对手行名',
            channel: '交易渠道',
            branch_name: '交易机构名称',
            remark: ['利率', '是否代理人'],
        },
        defaults: null,
        column_splits: null,
        debit_credit_mappings: null,
    },
    {
        name: '中国银行多 Sheet 流水模板',
        data_type: 'bank',
        template_key: 'boc_workbook_template',
        adapter_id: 'boc_workbook_statement',
        adapter_version: '1.0.0',
        mappings: {
            account_name: 'account_name',
            account: 'account',
            sub_account: 'sub_account',
            card_number: 'card_number',
            id_card: 'id_card',
            phone: 'phone',
            transaction_time: 'transaction_time',
            transaction_type: 'transaction_type',
            debit_credit_flag: 'debit_credit_flag',
            currency: 'currency',
            amount: 'amount',
            balance: 'balance',
            opponent_name: 'opponent_name',
            opponent_account: 'opponent_account',
            opponent_bank: 'opponent_bank',
            trading_outlet: 'trading_outlet',
            teller_code: 'teller_code',
            branch_name: 'branch_name',
            merchant: 'merchant',
            terminal_number: 'terminal_number',
            ip_address: 'ip_address',
            mac_address: 'mac_address',
            sub_serial_number: 'sub_serial_number',
            serial_number: 'serial_number',
            summary: 'summary',
            remark: 'remark',
            account_status: 'account_status',
            open_date: 'open_date',
            open_org_code: 'open_org_code',
            open_org_name: 'open_org_name',
        },
        defaults: null,
        column_splits: null,
        debit_credit_mappings: null,
    },
    {
        name: '赣州银行流水模板',
        data_type: 'bank',
        template_key: 'ganzhou_bank_template',
        adapter_id: 'ganzhou_bank_statement',
        adapter_version: '1.0.0',
        mappings: {
            account_name: '账户名称',
            account: '账号',
            id_card: '证件号码',
            open_org_name: '开户行',
            sub_account: '子账户序号',
            currency: '币种',
            teller_code: '交易柜员',
            transaction_time: '交易日期',
            amount: '交易金额',
            balance: '余额',
            summary: '摘要',
            opponent_account: '对方账号及名称',
            opponent_bank: '对方开户行名称',
            remark: '附言',
        },
        defaults: null,
        column_splits: null,
        debit_credit_mappings: null,
    },
    {
        name: '江西银行流水模板',
        data_type: 'bank',
        template_key: 'jiangxi_bank_template',
        adapter_id: 'jiangxi_bank_statement',
        adapter_version: '1.0.0',
        mappings: {
            bank_name: ['银行', '银行名称'],
            account_name: ['户名', '客户名称'],
            account: ['账号/卡号', '账号', '本方账号'],
            card_number: ['卡号', '本方卡号', '交易账号'],
            id_card: ['证件号码', '身份证号'],
            phone: ['联系电话', '手机号码'],
            open_org_name: ['开户机构', '开户机构名称'],
            account_status: '账户状态',
            transaction_time: ['交易日期', '交易时间'],
            transaction_type: ['交易名称', '现转类型'],
            currency: '币种',
            amount: '交易金额',
            balance: ['账户余额', '余额'],
            debit_credit_flag: ['借贷标志', '借贷方向'],
            channel: ['渠道', '交易渠道'],
            opponent_account: '对方账号',
            opponent_card_number: '对方卡号',
            opponent_name: ['对方户名', '对方姓名'],
            opponent_bank: ['对方机构名称', '对方行名'],
            branch_name: ['交易机构', '交易机构名称'],
            serial_number: ['柜员流水号', '流水号'],
            summary: ['银行摘要', '客户摘要', '电子摘要', '附言', '摘要'],
            remark: '备注',
        },
        defaults: null,
        column_splits: [],
        debit_credit_mappings: {
            贷: 'inflow',
            借: 'outflow',
        },
    },
    {
        name: '九江银行账户流水模板',
        data_type: 'bank',
        template_key: 'jiujiang_bank_statement_template',
        adapter_id: 'jiujiang_bank_statement',
        adapter_version: '1.0.0',
        mappings: {
            bank_name: '银行',
            account_name: '户名',
            account: ['账号/卡号', '账号'],
            card_number: '卡号',
            transaction_time: ['交易日期', '交易时间'],
            transaction_type: ['交易名称', '现转类型'],
            currency: '币种',
            amount: '交易金额',
            balance: ['账户余额', '余额'],
            debit_credit_flag: '借贷标志',
            channel: '渠道',
            opponent_account: '对方账号',
            opponent_card_number: '对方卡号',
            opponent_name: '对方户名',
            opponent_bank: '对方机构名称',
            branch_name: '交易机构',
            serial_number: '柜员流水号',
            summary: ['银行摘要', '客户摘要', '电子摘要'],
            remark: ['附言', '备注'],
        },
        defaults: null,
        column_splits: [],
        debit_credit_mappings: {
            贷方: 'inflow',
            借方: 'outflow',
            贷: 'inflow',
            借: 'outflow',
        },
    },
];

export async function ensureBuiltinImportTemplates(knex: Knex): Promise<void> {
    for (const tpl of BUILTIN_SYSTEM_IMPORT_TEMPLATES) {
        const existing = await knex('import_validation_templates')
            .where('data_type', tpl.data_type)
            .andWhere((builder) => {
                builder.where('name', tpl.name).orWhere('template_key', tpl.template_key);
            })
            .first();

        const payload = {
            name: tpl.name,
            data_type: tpl.data_type,
            mappings: JSON.stringify(tpl.mappings),
            defaults: tpl.defaults ? JSON.stringify(tpl.defaults) : null,
            column_splits: tpl.column_splits ? JSON.stringify(tpl.column_splits) : null,
            debit_credit_mappings: tpl.debit_credit_mappings
                ? JSON.stringify(tpl.debit_credit_mappings)
                : null,
            adapter_id: tpl.adapter_id,
            adapter_version: tpl.adapter_version,
            template_key: tpl.template_key,
            source: 'system',
            is_system: true,
        };

        if (existing) {
            await knex('import_validation_templates')
                .where('id', existing.id)
                .update({
                    ...payload,
                    updated_at: knex.fn.now(),
                });
        } else {
            await knex('import_validation_templates').insert({
                ...payload,
                created_at: knex.fn.now(),
                updated_at: knex.fn.now(),
            });
        }
    }
}
