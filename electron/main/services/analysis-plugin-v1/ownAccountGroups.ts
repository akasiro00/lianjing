/**
 * @file ownAccountGroups.ts
 * @description "本人账户"对照表：卡号/账号 → 本人组（审查报告 M-4）。
 *
 * 认定规则（按优先级）：
 * 1. 同一档案（profile_entities.accounts）下的卡互为本人；
 * 2. 未建档时，流水里户名 + 证件号都相同的卡互为本人；
 * 3. 只有户名相同不算（重名常见）。一张卡在流水里对应多个"户名+证件号"时视为不可靠，不归组。
 * 对手卡号、证件号都缺失时无法判断，不排除（宁可多报，不漏掉线索）。
 */
import type { Knex } from 'knex';

export interface OwnAccountGroups {
    ownerOf(card: unknown): string | undefined;
    isSelfTransfer(row: Record<string, unknown>): boolean;
    size: number;
}

function text(value: unknown): string {
    return String(value ?? '').trim();
}

export async function loadOwnAccountGroups(caseKnex: Knex): Promise<OwnAccountGroups> {
    const ownerByCard = new Map<string, string>();

    if (await caseKnex.schema.hasTable('bank_transactions')) {
        const columns = await caseKnex('bank_transactions').columnInfo();
        const cardExpr = columns.card_number && columns.account
            ? "COALESCE(NULLIF(TRIM(card_number), ''), TRIM(account))"
            : columns.card_number ? 'TRIM(card_number)' : columns.account ? 'TRIM(account)' : '';
        if (cardExpr && columns.account_name && columns.id_card) {
            const rows = await caseKnex('bank_transactions')
                .select(caseKnex.raw(`${cardExpr} AS card`))
                .select(caseKnex.raw("MIN(TRIM(account_name) || '|' || UPPER(TRIM(id_card))) AS owner"))
                .whereRaw(`${cardExpr} <> ''`)
                .andWhereRaw("TRIM(COALESCE(account_name, '')) <> ''")
                .andWhereRaw("TRIM(COALESCE(id_card, '')) <> ''")
                .groupByRaw(cardExpr)
                .havingRaw("COUNT(DISTINCT TRIM(account_name) || '|' || UPPER(TRIM(id_card))) = 1") as Array<{ card: string; owner: string }>;
            rows.forEach(row => ownerByCard.set(text(row.card), `idcard:${text(row.owner)}`));
        }
    }

    // 档案优先：同一档案下的卡覆盖按户名+证件号归的组
    if (await caseKnex.schema.hasTable('profile_entities')) {
        const profiles = await caseKnex('profile_entities').select('id', 'accounts') as Array<{ id: unknown; accounts: unknown }>;
        for (const profile of profiles) {
            let accounts: unknown = profile.accounts;
            try {
                if (typeof accounts === 'string') accounts = JSON.parse(accounts);
            } catch {
                accounts = [profile.accounts];
            }
            const list = Array.isArray(accounts) ? accounts : [accounts];
            for (const account of list) {
                const card = text(account);
                if (card) ownerByCard.set(card, `profile:${text(profile.id)}`);
            }
        }
    }

    const ownerOf = (card: unknown) => {
        const key = text(card);
        return key ? ownerByCard.get(key) : undefined;
    };

    return {
        ownerOf,
        size: ownerByCard.size,
        isSelfTransfer(row) {
            const source = ownerOf(row.card_number) || ownerOf(row.account);
            if (!source) return false;
            const opponent = ownerOf(row.opponent_card_number) || ownerOf(row.opponent_account);
            return Boolean(opponent) && opponent === source;
        },
    };
}

/** 插件参数"排除本人账户互转"，默认开启 */
export function shouldExcludeOwnTransfers(params: Record<string, unknown>): boolean {
    return params.excludeOwnTransfers !== false && params.excludeOwnTransfers !== 'false';
}
