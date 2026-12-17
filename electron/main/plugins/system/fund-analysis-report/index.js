const SOURCE_FIELDS = [
  'id', 'account_name', 'account', 'card_number', 'debit_credit_flag',
  'transaction_type', 'transaction_time', 'amount', 'opponent_name',
  'opponent_account', 'opponent_card_number', 'summary', 'remark',
  'bank_name', 'open_org_name', 'branch_name', 'trading_outlet', 'channel',
];

const RESULT_COLUMNS = [
  ['index', '序号', 'number'],
  ['subject_key', '分析对象标识', 'text'],
  ['subject_name', '分析对象', 'text'],
  ['section', '报告章节', 'text'],
  ['row_type', '内容类型', 'text'],
  ['bank_name', '银行', 'text'],
  ['bank_count', '银行数', 'number'],
  ['card_number', '银行卡号', 'text'],
  ['card_tail', '银行卡尾号', 'text'],
  ['card_count', '银行卡数', 'number'],
  ['counterparty_name', '对方户名', 'text'],
  ['transaction_count', '交易次数', 'number'],
  ['income_count', '转入笔数', 'number'],
  ['income_amount', '转入金额', 'currency'],
  ['expense_count', '转出笔数', 'number'],
  ['expense_amount', '转出金额', 'currency'],
  ['total_amount', '总交易金额', 'currency'],
  ['net_amount', '净转入金额', 'currency'],
  ['cash_deposit_count', '现金存款笔数', 'number'],
  ['cash_deposit_amount', '现金存款金额', 'currency'],
  ['incoming_transfer_count', '接受他人转账笔数', 'number'],
  ['incoming_transfer_amount', '接受他人转账金额', 'currency'],
  ['outgoing_transfer_count', '转账他人笔数', 'number'],
  ['outgoing_transfer_amount', '转账他人金额', 'currency'],
  ['first_time', '首次交易时间', 'text'],
  ['last_time', '末次交易时间', 'text'],
  ['purpose', '银行卡用途', 'text'],
  ['note', '备注', 'text'],
  ['row_ids', '流水ID列表', 'text'],
];

const CASH_DEPOSIT_PATTERN = /存现|现金存入|现金存款|现金缴存|柜面存|atm存/i;
const CASH_WITHDRAW_PATTERN = /取现|取款|现金支取|现金提取|柜面取|atm取/i;

const text = value => String(value == null ? '' : value).trim();
const money = value => {
  const parsed = Number(String(value == null ? '' : value).replace(/,/g, ''));
  return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
};
const roundMoney = value => Number(Number(value || 0).toFixed(2));
const direction = row => {
  const flag = text(row.debit_credit_flag || row.transaction_type).toLowerCase();
  if (['出', '支', '借', '取', '消费', '转出', 'debit'].some(item => flag.includes(item))) return 'out';
  if (['入', '进', '贷', '存', '收入', '转入', 'credit'].some(item => flag.includes(item))) return 'in';
  return Number(row.amount) < 0 ? 'out' : 'in';
};
const transactionText = row => [
  row.summary, row.remark, row.transaction_type, row.channel, row.trading_outlet,
].map(text).filter(Boolean).join(' ');
const isCashDeposit = row => direction(row) === 'in' && CASH_DEPOSIT_PATTERN.test(transactionText(row));
const isCashWithdraw = row => direction(row) === 'out' && CASH_WITHDRAW_PATTERN.test(transactionText(row));
const cardOf = row => text(row.card_number || row.account);
const opponentOf = row => text(row.opponent_name || row.opponent_account || row.opponent_card_number);
const bankOf = row => text(row.bank_name || row.open_org_name || row.branch_name);
const cardTail = card => {
  const value = text(card);
  return value.length > 4 ? value.slice(-4) : value;
};
const scalar = value => value == null
  ? null
  : (['string', 'number', 'boolean'].includes(typeof value) ? value : JSON.stringify(value));
const rowIds = rows => JSON.stringify(Array.from(new Set(rows
  .map(row => row && typeof row === 'object' ? row.id : row)
  .filter(value => value !== null && value !== undefined && text(value)))).slice(0, 200));
const timeRange = rows => {
  const values = rows.map(row => text(row.transaction_time)).filter(Boolean).sort();
  return { first_time: values[0] || '', last_time: values[values.length - 1] || '' };
};
const aggregate = rows => {
  let incomeCount = 0;
  let incomeAmount = 0;
  let expenseCount = 0;
  let expenseAmount = 0;
  rows.forEach(row => {
    if (direction(row) === 'out') {
      expenseCount += 1;
      expenseAmount += money(row.amount);
    } else {
      incomeCount += 1;
      incomeAmount += money(row.amount);
    }
  });
  return {
    transaction_count: rows.length,
    income_count: incomeCount,
    income_amount: roundMoney(incomeAmount),
    expense_count: expenseCount,
    expense_amount: roundMoney(expenseAmount),
    total_amount: roundMoney(incomeAmount + expenseAmount),
    net_amount: roundMoney(incomeAmount - expenseAmount),
    ...timeRange(rows),
    row_ids: rowIds(rows),
  };
};
const groupRows = (rows, keyOf) => {
  const groups = new Map();
  rows.forEach(row => {
    const key = keyOf(row);
    if (!key) return;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  });
  return groups;
};
const withinDateRange = (row, params) => {
  const value = text(row.transaction_time);
  if (!value) return !text(params.startDate) && !text(params.endDate);
  if (text(params.startDate) && value < text(params.startDate)) return false;
  if (text(params.endDate) && value > `${text(params.endDate)} 23:59:59`) return false;
  return true;
};
const readAll = () => {
  const rows = [];
  let cursor = null;
  do {
    if (sdk.progress.isCancelled()) throw new Error('[CANCELLED] system algorithm cancelled');
    const page = sdk.data.queryPage({
      dataType: 'bank',
      fields: SOURCE_FIELDS,
      cursor,
      limit: 1000,
      sort: [{ field: 'id', direction: 'asc' }],
    });
    rows.push(...page.rows);
    cursor = page.nextCursor || null;
  } while (cursor);
  return rows;
};

const createSubjects = (selection, bankRows) => {
  const selectedCards = new Set((selection.bankCards || []).map(text).filter(Boolean));
  const claimedCards = new Set();
  const subjects = (selection.subjects || []).map((subject, index) => {
    const cards = new Set((subject.bankCards || []).map(text).filter(card => (
      (!selectedCards.size || selectedCards.has(card)) && !claimedCards.has(card)
    )));
    cards.forEach(card => claimedCards.add(card));
    return {
      key: `${text(subject.type) || 'other'}:${text(subject.id) || index + 1}`,
      name: text(subject.name) || `对象${index + 1}`,
      cards,
    };
  });
  const ownerByCard = new Map();
  bankRows.forEach(row => {
    const card = cardOf(row);
    if (card && !ownerByCard.has(card)) ownerByCard.set(card, text(row.account_name) || card);
  });
  selectedCards.forEach(card => {
    if (!claimedCards.has(card)) subjects.push({
      key: `bankCard:${card}`,
      name: ownerByCard.get(card) || card,
      cards: new Set([card]),
    });
  });
  if (!subjects.length) {
    Array.from(new Set(bankRows.map(row => text(row.account_name)).filter(Boolean))).forEach((name, index) => {
      subjects.push({ key: `accountName:${index + 1}`, name, cards: new Set() });
    });
  }
  return subjects;
};

const purposeOf = rows => {
  const values = [];
  const seen = new Set();
  rows.forEach(row => {
    [row.transaction_type, row.summary, row.remark, row.channel].map(text).filter(Boolean).forEach(value => {
      if (!seen.has(value) && values.length < 12) {
        seen.add(value);
        values.push(value);
      }
    });
  });
  return values.join('、') || '未识别明确用途';
};

const baseRow = (subject, section, rowType, sourceRows) => ({
  subject_key: subject.key,
  subject_name: subject.name,
  section,
  row_type: rowType,
  ...aggregate(sourceRows),
});

module.exports = {
  run(input) {
    const params = input.params || {};
    const minAmount = Math.max(0, Number(params.minAmount || 0));
    const topN = Math.min(200, Math.max(10, Number(params.topN || 50)));
    const bankRows = readAll().filter(row => money(row.amount) >= minAmount && withinDateRange(row, params));
    const subjects = createSubjects(input.selection || {}, bankRows);
    const rows = [];

    subjects.forEach(subject => {
      const subjectRows = bankRows.filter(row => {
        const card = cardOf(row);
        return subject.cards.size ? subject.cards.has(card) : text(row.account_name) === subject.name;
      });
      const bankNames = Array.from(new Set(subjectRows.map(bankOf).filter(Boolean)));
      const cardGroups = groupRows(subjectRows, cardOf);
      if (!cardGroups.size) subject.cards.forEach(card => cardGroups.set(card, []));

      rows.push({
        ...baseRow(subject, '银行流水情况', 'subject_summary', subjectRows),
        bank_count: bankNames.length,
        card_count: cardGroups.size,
        bank_name: bankNames.join('、'),
      });

      const sortedCards = Array.from(cardGroups.entries()).sort((left, right) => (
        aggregate(right[1]).total_amount - aggregate(left[1]).total_amount
      ));
      sortedCards.forEach(([card, cardRows]) => rows.push({
        ...baseRow(subject, '银行流水情况', 'bank_card_summary', cardRows),
        bank_name: bankOf(cardRows[0] || {}) || '未识别银行',
        card_number: card,
        card_tail: cardTail(card),
        purpose: purposeOf(cardRows),
      }));

      const cashRows = subjectRows.filter(isCashDeposit);
      const cashGroups = groupRows(cashRows, cardOf);
      if (!cashGroups.size) cashGroups.set(sortedCards[0]?.[0] || Array.from(subject.cards)[0] || '', []);
      Array.from(cashGroups.entries()).forEach(([card, cardRows]) => rows.push({
        ...baseRow(subject, '现金存款情况', 'cash_deposit_summary', cardRows),
        bank_name: bankOf(cardRows[0] || {}) || bankOf((cardGroups.get(card) || [])[0] || {}) || '未识别银行',
        card_number: card,
        card_tail: cardTail(card),
        note: cardRows.length ? '按摘要、备注、交易类型和渠道识别现金存入' : '未发现现金存入记录',
      }));

      const opponentGroups = groupRows(subjectRows, opponentOf);
      const opponents = Array.from(opponentGroups.entries())
        .map(([opponent, opponentRows]) => ({ opponent, opponentRows, values: aggregate(opponentRows) }))
        .sort((left, right) => right.values.income_amount - left.values.income_amount
          || right.values.total_amount - left.values.total_amount)
        .slice(0, topN);
      if (!opponents.length) opponents.push({ opponent: '无明确交易对手', opponentRows: [], values: aggregate([]) });
      opponents.forEach(item => rows.push({
        ...baseRow(subject, '资金往来情况', 'counterparty_summary', item.opponentRows),
        counterparty_name: item.opponent,
        note: item.opponentRows.length ? '按对方户名、账号或卡号归集' : '未识别到有效交易对手',
      }));

      const primary = sortedCards[0] || [Array.from(subject.cards)[0] || '', []];
      const primaryCard = primary[0];
      const primaryRows = primary[1];
      const primaryCashRows = primaryRows.filter(isCashDeposit);
      const primaryIncomingRows = primaryRows.filter(row => direction(row) === 'in' && !isCashDeposit(row));
      const primaryOutgoingRows = primaryRows.filter(row => direction(row) === 'out' && !isCashWithdraw(row));
      rows.push({
        ...baseRow(subject, '主要银行卡分析', 'primary_card_summary', primaryRows),
        bank_name: bankOf(primaryRows[0] || {}) || '未识别银行',
        card_number: primaryCard,
        card_tail: cardTail(primaryCard),
        cash_deposit_count: primaryCashRows.length,
        cash_deposit_amount: roundMoney(primaryCashRows.reduce((sum, row) => sum + money(row.amount), 0)),
        incoming_transfer_count: primaryIncomingRows.length,
        incoming_transfer_amount: roundMoney(primaryIncomingRows.reduce((sum, row) => sum + money(row.amount), 0)),
        outgoing_transfer_count: primaryOutgoingRows.length,
        outgoing_transfer_amount: roundMoney(primaryOutgoingRows.reduce((sum, row) => sum + money(row.amount), 0)),
      });

      const incomingGroups = groupRows(primaryIncomingRows, opponentOf);
      Array.from(incomingGroups.entries())
        .map(([opponent, incomingRows]) => ({ opponent, incomingRows, total: aggregate(incomingRows).total_amount }))
        .sort((left, right) => right.total - left.total)
        .slice(0, topN)
        .forEach(item => rows.push({
          ...baseRow(subject, '主要银行卡分析', 'primary_card_incoming', item.incomingRows),
          bank_name: bankOf(primaryRows[0] || {}) || '未识别银行',
          card_number: primaryCard,
          card_tail: cardTail(primaryCard),
          counterparty_name: item.opponent,
          note: '接受他人转账',
        }));
    });

    const indexedRows = rows.map((row, index) => ({ ...row, index: index + 1 }));
    const dataset = sdk.output.createDataset({
      name: 'results',
      label: '资金分析报告',
      columns: RESULT_COLUMNS.map(([key, label, type]) => ({ key, label, type })),
    });
    for (let offset = 0; offset < indexedRows.length; offset += 500) {
      const pageRows = indexedRows.slice(offset, offset + 500).map(row => Object.fromEntries(
        RESULT_COLUMNS.map(([key]) => [key, scalar(row[key])]),
      ));
      if (pageRows.length) sdk.output.appendPage({ datasetId: dataset.datasetId, rows: pageRows });
    }
    sdk.progress.report({ percent: 100, message: '资金分析报告生成完成' });
    return {
      summary: {
        matchedCount: bankRows.length,
        subjects: subjects.map(subject => ({ key: subject.key, name: subject.name })),
        startDate: text(params.startDate),
        endDate: text(params.endDate),
      },
      datasets: [{ datasetId: dataset.datasetId, name: 'results', label: '资金分析报告' }],
    };
  },
};
