module.exports = {
  run: function (input) {
    const threshold = Math.max(0, Number(input.params.amountThreshold || 0));
    const dataset = sdk.output.createDataset({
      name: 'matches',
      label: '大额整数交易明细',
      columns: [
        { key: 'row_id', label: '流水 ID', type: 'number' },
        { key: 'transaction_time', label: '交易时间', type: 'datetime' },
        { key: 'card_number', label: '本方卡号', type: 'text' },
        { key: 'debit_credit_flag', label: '收支方向', type: 'text' },
        { key: 'amount', label: '交易金额', type: 'currency' },
        { key: 'opponent_name', label: '对方名称', type: 'text' },
        { key: 'opponent_account', label: '对方账号', type: 'text' },
        { key: 'summary', label: '摘要', type: 'text' }
      ]
    });
    let cursor = null;
    let matchedCount = 0;
    let totalAmount = 0;
    do {
      const page = sdk.data.queryPage({
        dataType: 'bank',
        fields: [
          'id', 'transaction_time', 'amount', 'card_number', 'debit_credit_flag',
          'opponent_name', 'opponent_account', 'summary'
        ],
        where: [{ field: 'amount', op: 'gte', value: threshold }],
        sort: [{ field: 'id', direction: 'asc' }],
        cursor: cursor,
        limit: 200
      });
      const outputRows = [];
      page.rows.forEach(function (row) {
        const amount = Math.abs(Number(row.amount) || 0);
        if (amount < threshold || amount % 1000 !== 0) return;
        matchedCount += 1;
        totalAmount += amount;
        outputRows.push({
          row_id: row.id,
          transaction_time: String(row.transaction_time || ''),
          card_number: String(row.card_number || ''),
          debit_credit_flag: String(row.debit_credit_flag || ''),
          amount: Number(amount.toFixed(2)),
          opponent_name: String(row.opponent_name || ''),
          opponent_account: String(row.opponent_account || ''),
          summary: String(row.summary || '')
        });
      });
      if (outputRows.length > 0) {
        sdk.output.appendPage({ datasetId: dataset.datasetId, rows: outputRows });
      }
      cursor = page.nextCursor;
      sdk.progress.report({ percent: cursor ? 50 : 100, message: '正在扫描大额整数交易' });
      if (sdk.progress.isCancelled()) throw new Error('analysis cancelled');
    } while (cursor);
    return {
      summary: { matchedCount: matchedCount, totalAmount: Number(totalAmount.toFixed(2)) },
      datasets: [dataset]
    };
  }
};
