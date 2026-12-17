import type { Knex } from 'knex';
import { getCaseDatabaseInfo } from '../../database/knex';
import * as logger from '../../utils/logger';
import { MoneyFlowQueryBuilder } from '../analysis/MoneyFlowQueryBuilder';
import { getDataSchemaService } from '../data-schema/dataSchemaAccessor';
import {
    MONEY_FLOW_TABLE,
    MoneyFlowColumnContext,
    applyDirectionFilter,
    applyOpponentIdentityFilter,
    applySourceIdentityFilter,
    buildOpponentIdentitySql,
    filterExistingMoneyFlowFields,
} from './moneyFlowColumns';
import {
    MONEY_FLOW_DETAIL_FIELDS,
    MONEY_FLOW_LIMIT_PER_NODE,
    MoneyFlowFilters,
} from './moneyFlowTypes';

function prepareTargets(value: string): string[] {
    return [value];
}

async function getValidBankFields(columnContext: MoneyFlowColumnContext): Promise<string[]> {
    const schema = getDataSchemaService();
    const schemaFields = await schema.validateFields('bank', MONEY_FLOW_DETAIL_FIELDS);
    const existingFields = filterExistingMoneyFlowFields(columnContext, schemaFields);

    if (existingFields.length > 0) {
        return existingFields;
    }

    const fallbackFields = filterExistingMoneyFlowFields(columnContext, ['id', 'amount']);
    return fallbackFields.length > 0 ? fallbackFields : ['*'];
}

function getOtherNodeContext(source: string, target: string): { realNode: string; direction: 'in' | 'out' } {
    if (target.startsWith('Others_OUT_') || target.startsWith('Others_IN_')) {
        const parts = target.split('_');
        return {
            realNode: parts.length >= 4 ? parts[2] : source,
            direction: 'out',
        };
    }

    const parts = source.split('_');
    return {
        realNode: parts.length >= 4 ? parts[2] : target,
        direction: 'in',
    };
}

function applyOtherDirectionFilter(
    detailQuery: Knex.QueryBuilder,
    columnContext: MoneyFlowColumnContext,
    realNodeTargets: string[],
    direction: 'in' | 'out',
    topIds: string[],
): void {
    detailQuery.where(function (this: Knex.QueryBuilder) {
        applySourceIdentityFilter(this, columnContext, realNodeTargets);
    });

    applyDirectionFilter(detailQuery, columnContext, direction);

    if (topIds.length === 0) {
        return;
    }

    const placeholders = topIds.map(() => '?').join(',');
    const opponentIdentitySql = buildOpponentIdentitySql(columnContext);
    detailQuery.andWhereRaw(`${opponentIdentitySql} NOT IN (${placeholders})`, topIds);
}

function orderDetails(query: Knex.QueryBuilder, columnContext: MoneyFlowColumnContext): Knex.QueryBuilder {
    if (columnContext.hasTransactionTime) {
        return query.orderBy('transaction_time', 'desc');
    }

    if (columnContext.columns.has('id')) {
        return query.orderBy('id', 'desc');
    }

    return query;
}

async function buildOtherNodeDetails(
    knex: Knex,
    queryBuilder: MoneyFlowQueryBuilder,
    source: string,
    target: string,
    filters?: MoneyFlowFilters,
): Promise<any[]> {
    const { realNode, direction } = getOtherNodeContext(source, target);
    const columnContext = await queryBuilder.getColumnContext();
    const topRows = direction === 'out'
        ? await queryBuilder.buildOutFlowQuery(realNode, filters)
        : await queryBuilder.buildInFlowQuery(realNode, filters);

    const topIds = topRows
        .slice(0, MONEY_FLOW_LIMIT_PER_NODE)
        .map((row: any) => direction === 'out' ? row.target_node : row.source_node)
        .filter((id: any) => id);

    const detailQuery = knex(MONEY_FLOW_TABLE);
    applyOtherDirectionFilter(detailQuery, columnContext, prepareTargets(realNode), direction, topIds);

    const validFields = await getValidBankFields(columnContext);
    logger.debug('[MoneyFlow] getFlowDetails (Others) validFields:', validFields);

    queryBuilder.applyFilters(detailQuery, filters, columnContext);
    const results = await orderDetails(detailQuery.select(validFields as any), columnContext).limit(1000);

    if (results.length > 0) {
        logger.debug('[MoneyFlow] getFlowDetails (Others) first row:', results[0]);
    } else {
        logger.debug('[MoneyFlow] getFlowDetails (Others) no results found');
    }

    return results;
}

async function buildNormalNodeDetails(
    knex: Knex,
    queryBuilder: MoneyFlowQueryBuilder,
    source: string,
    target: string,
    filters?: MoneyFlowFilters,
): Promise<any[]> {
    const sourceTargets = prepareTargets(source);
    const targetTargets = prepareTargets(target);
    const columnContext = await queryBuilder.getColumnContext();
    const query = knex(MONEY_FLOW_TABLE)
        .where(function (this: Knex.QueryBuilder) {
            this.where(function (this: Knex.QueryBuilder) {
                applySourceIdentityFilter(this, columnContext, sourceTargets);
            })
                .andWhere(function (this: Knex.QueryBuilder) {
                    applyOpponentIdentityFilter(this, columnContext, targetTargets);
                })
                .andWhere(function (this: Knex.QueryBuilder) {
                    applyDirectionFilter(this, columnContext, 'out');
                });
        })
        .orWhere(function (this: Knex.QueryBuilder) {
            this.where(function (this: Knex.QueryBuilder) {
                applySourceIdentityFilter(this, columnContext, targetTargets);
            })
                .andWhere(function (this: Knex.QueryBuilder) {
                    applyOpponentIdentityFilter(this, columnContext, sourceTargets);
                })
                .andWhere(function (this: Knex.QueryBuilder) {
                    applyDirectionFilter(this, columnContext, 'in');
                });
        });

    const validFields = await getValidBankFields(columnContext);
    logger.debug('[MoneyFlow] getFlowDetails (Normal) validFields:', validFields);

    queryBuilder.applyFilters(query, filters, columnContext);
    const results = await orderDetails(query.select(validFields as any), columnContext).limit(1000);

    if (results.length > 0) {
        logger.debug('[MoneyFlow] getFlowDetails (Normal) first row:', results[0]);
    } else {
        logger.debug('[MoneyFlow] getFlowDetails (Normal) no results found');
    }

    return results;
}

export async function getMoneyFlowDetails(
    caseId: number,
    source: string,
    target: string,
    filters?: MoneyFlowFilters,
): Promise<any[]> {
    try {
        const { knex } = await getCaseDatabaseInfo(caseId);
        const queryBuilder = new MoneyFlowQueryBuilder(knex);
        const isOthersTarget = target.startsWith('Others_OUT_') || target.startsWith('Others_IN_');
        const isOthersSource = source.startsWith('Others_OUT_') || source.startsWith('Others_IN_');

        if (isOthersTarget || isOthersSource) {
            return buildOtherNodeDetails(knex, queryBuilder, source, target, filters);
        }

        return buildNormalNodeDetails(knex, queryBuilder, source, target, filters);
    } catch (error: any) {
        logger.error(`[MoneyFlow] Failed to get flow details for ${source}->${target}`, error);
        return [];
    }
}
