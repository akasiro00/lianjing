const text = (value) => String(value ?? '').trim();
const amount = (value) => {
  const parsed = Number(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
};
const direction = (row) => {
  const flag = text(row.debit_credit_flag || row.transaction_type || row.direction).toLowerCase();
  if (['d', 'debit', 'dr'].includes(flag)) return '出';
  if (['c', 'credit', 'cr'].includes(flag)) return '进';
  if (['出', '支', '借', '取', '消费', '转出', 'debit'].some((item) => flag.includes(item))) return '出';
  if (['入', '进', '贷', '存', '收入', '转入', 'credit'].some((item) => flag.includes(item))) return '进';
  return Number(row.amount) < 0 ? '出' : '进';
};
const classify = (row) => {
  const content = text(row.summary) + ' ' + text(row.remark) + ' ' + text(row.debit_credit_flag) + ' ' + text(row.transaction_type);
  if (/取现|取款|ATM取|现金支取/.test(content)) return 'withdraw';
  if (/存现|存款|现金存入|柜台存/.test(content)) return 'deposit';
  return 'transfer';
};

module.exports = {
  run(input) {
    const params = input.params || {};
    const threshold = Math.max(0, Number(params.amountThreshold || 0));
    const mode = text(params.mode || 'all');
    const dataset = sdk.output.createDataset({
      name: 'matches',
      label: '大额转账存取明细',
      columns: [
        { key: 'index', label: '序号', type: 'number' },
        { key: 'type', label: '类型', type: 'text' },
        { key: 'account_name', label: '本方户名', type: 'text' },
        { key: 'card_number', label: '本方卡号', type: 'text' },
        { key: 'transaction_time', label: '交易时间', type: 'datetime' },
        { key: 'direction', label: '借贷标志', type: 'text' },
        { key: 'amount', label: '交易金额', type: 'currency' },
        { key: 'opponent', label: '对方信息', type: 'text' },
        { key: 'summary', label: '交易摘要', type: 'text' },
        { key: 'row_id', label: '流水 ID', type: 'number' }
      ]
    });
    let cursor = null;
    let index = 0;
    let matched = 0;
    let totalAmount = 0;
    do {
      const page = sdk.data.queryPage({
        dataType: 'bank',
        fields: ['id', 'transaction_time', 'amount', 'account_name', 'card_number', 'account', 'bank_name', 'debit_credit_flag', 'transaction_type', 'opponent_name', 'opponent_account', 'opponent_card_number', 'summary', 'remark'],
        where: [{ field: 'amount', op: 'gte', value: threshold }],
        sort: [{ field: 'id', direction: 'asc' }],
        cursor: cursor,
        limit: 100
      });
      const outputRows = [];
      page.rows.forEach((row) => {
        const value = amount(row.amount);
        const category = classify(row);
        if (value < threshold || (mode !== 'all' && category !== mode)) return;
        index += 1;
        matched += 1;
        totalAmount += value;
        outputRows.push({
          index: index,
          type: category === 'withdraw' ? '取款' : category === 'deposit' ? '存款' : '转账',
          account_name: text(row.account_name),
          card_number: text(row.card_number || row.account),
          transaction_time: text(row.transaction_time),
          direction: direction(row),
          amount: Number(value.toFixed(2)),
          opponent: text(row.opponent_name || row.opponent_account || row.opponent_card_number),
          summary: text(row.summary || row.remark),
          row_id: row.id
        });
      });
      if (outputRows.length > 0) sdk.output.appendPage({ datasetId: dataset.datasetId, rows: outputRows });
      cursor = page.nextCursor;
      sdk.progress.report({ percent: cursor ? 50 : 100, message: '正在扫描银行流水' });
      if (sdk.progress.isCancelled()) throw new Error('analysis cancelled');
    } while (cursor);
    return {
      summary: { matchedCount: matched, totalAmount: Number(totalAmount.toFixed(2)) },
      datasets: [dataset]
    };
  }
};
