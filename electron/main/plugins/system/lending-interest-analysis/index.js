const DAY_MS = 24 * 60 * 60 * 1000;
const LENDING_KEYWORDS = ['借款', '还款', '利息', '周转', '过桥', '垫资', '备用金', '往来款'];
const INTEREST_LIKE_KEYWORDS = ['服务费', '咨询费', '顾问费', '辛苦费', '好处费', '茶水费', '返点', '收益', '分成', '利润', '保证金退还', '往来款'];
const SUGGESTED_MATERIALS = '借条、借款合同、聊天记录、通话记录、抵押担保材料、企业资金用途、双方关系说明';

const text = (value) => String(value ?? '').trim();
const unique = (items) => Array.from(new Set(items.map((item) => text(item)).filter(Boolean)));
const amount = (value) => {
  const parsed = Number(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
};
const signedAmount = (value) => {
  const parsed = Number(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};
const finish = (value, digits = 2) => Number(Number(value || 0).toFixed(digits));
const toMs = (value) => {
  const source = text(value);
  if (!source) return 0;
  const parsed = new Date(source.includes('T') ? source : source.replace(/-/g, '/')).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
};
const dateText = (value) => text(value).slice(0, 19) || '-';
const getCard = (row) => text(row.card_number || row.account);
const getOpponentAccount = (row) => text(row.opponent_account || row.opponent_card_number);
const getDirection = (row) => {
  const flag = text(row.debit_credit_flag || row.direction || row.transaction_type).toLowerCase();
  if (['d', 'debit', 'dr'].includes(flag)) return 'out';
  if (['c', 'credit', 'cr'].includes(flag)) return 'in';
  if (['出', '支', '借', '取', '消费', '转出', '付款', 'debit'].some((item) => flag.includes(item))) return 'out';
  if (['入', '进', '贷', '存', '收入', '转入', '收款', 'credit'].some((item) => flag.includes(item))) return 'in';
  const signed = signedAmount(row.amount);
  if (signed < 0) return 'out';
  if (signed > 0) return 'in';
  return '';
};
const buildSelection = (params) => {
  const selectedCards = new Set(unique(params.cardNumbers || []));
  const selectedNames = new Set();
  const subjectByCard = new Map();

  (params.subjects || []).forEach((subject) => {
    const name = text(subject.name || subject.id);
    if (name) selectedNames.add(name);
    (subject.bankCards || []).forEach((card) => {
      const cardText = text(card);
      if (!cardText) return;
      selectedCards.add(cardText);
      subjectByCard.set(cardText, name || cardText);
    });
  });

  return { selectedCards, selectedNames, subjectByCard };
};
const isSelectedRow = (row, selection) =>
  selection.selectedCards.has(row._card) || selection.selectedNames.has(row._accountName);
const selectedName = (row, selection) =>
  selection.subjectByCard.get(row._card) || row._accountName || row._card || '已选对象';
const accountMatched = (principals, repayments) => {
  const principalAccounts = new Set(principals.map((row) => row._opponentAccount).filter(Boolean));
  return repayments.some((row) => principalAccounts.has(row._opponentAccount));
};
const rateText = (value) => `${finish(value, 2)}%`;
const splitTokens = (value) => unique(String(value ?? '')
  .split(/[、,，;；\n\r\t ]+/)
  .map((item) => item.trim()));
const includesToken = (value, tokens) => {
  const valueText = text(value);
  return valueText && tokens.some((token) => valueText === token || valueText.includes(token) || token.includes(valueText));
};
const rowMatchesTokens = (row, tokens) => {
  if (!tokens.length) return false;
  return includesToken(row._accountName, tokens)
    || includesToken(row._card, tokens)
    || includesToken(row._opponentName, tokens)
    || includesToken(row._opponentAccount, tokens);
};
const getContent = (row) => [row.summary, row.remark, row.transaction_type, row.direction, row.debit_credit_flag]
  .map(text)
  .filter(Boolean)
  .join(' ');
const matchedKeywords = (rows) => {
  const content = rows.map((row) => row._content || getContent(row)).join(' ');
  return unique(LENDING_KEYWORDS.concat(INTEREST_LIKE_KEYWORDS).filter((keyword) => content.includes(keyword)));
};
const buildBorrowerGroup = (params) => {
  const tokens = splitTokens(params.borrowerAccountGroup || params.borrower_account_group);
  return {
    tokens,
    label: tokens.length ? `借款人账户组(${tokens.slice(0, 3).join('、')}${tokens.length > 3 ? '等' : ''})` : ''
  };
};
const borrowerKey = (row, borrowerGroup) => {
  if (rowMatchesTokens(row, borrowerGroup.tokens)) return borrowerGroup.label || '借款人账户组';
  return row._opponentName;
};
const borrowerDisplayName = (group) => {
  const aliases = unique(group.principals.concat(group.repayments).map((row) => row._opponentName));
  return group.borrowerGroupLabel || aliases.join('、') || group.borrower;
};
const monthDiffText = (startMs, endMs) => {
  const days = Math.max(1, Math.round((endMs - startMs) / DAY_MS));
  const months = days / 30.5;
  return months >= 1 ? `${finish(months, 1)}个月` : `${days}天`;
};
const repaymentWindowType = (days) => {
  if (days <= 30) return '短期过桥';
  if (days <= 180) return '短期借贷';
  if (days <= 730) return '长期借贷';
  return '超长期资金往来';
};
const regularIntervalType = (days) => {
  if (days >= 25 && days <= 35) return '按月收息';
  if (days >= 85 && days <= 95) return '按季收息';
  if (days >= 170 && days <= 190) return '半年收息';
  return '';
};
const detectPeriodicInterest = (repayments, principalAmount) => {
  if (principalAmount <= 0) return {
    detected: false,
    label: '否',
    amount: 0,
    count: 0,
    avgIntervalDays: 0,
    monthlyRate: 0
  };

  const smallPayments = repayments
    .filter((row) => row._amount > 0 && row._amount <= Math.max(1, principalAmount * 0.2))
    .sort((a, b) => a._timeMs - b._timeMs);
  if (smallPayments.length < 2) return {
    detected: false,
    label: '否',
    amount: 0,
    count: smallPayments.length,
    avgIntervalDays: 0,
    monthlyRate: 0
  };

  const intervals = [];
  for (let index = 1; index < smallPayments.length; index += 1) {
    intervals.push(Math.round((smallPayments[index]._timeMs - smallPayments[index - 1]._timeMs) / DAY_MS));
  }
  const avgIntervalDays = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  const intervalLabel = regularIntervalType(avgIntervalDays);
  const regular = Boolean(intervalLabel) || intervals.every((value) => Math.abs(value - avgIntervalDays) <= 6);
  if (!regular) return {
    detected: false,
    label: '否',
    amount: 0,
    count: smallPayments.length,
    avgIntervalDays: finish(avgIntervalDays, 1),
    monthlyRate: 0
  };

  const amountSum = smallPayments.reduce((sum, row) => sum + row._amount, 0);
  const avgPayment = amountSum / smallPayments.length;
  const monthlyRate = principalAmount > 0 && avgIntervalDays > 0
    ? avgPayment / principalAmount / (avgIntervalDays / 30) * 100
    : 0;

  return {
    detected: true,
    label: intervalLabel || `约每${finish(avgIntervalDays, 1)}天收息`,
    amount: amountSum,
    count: smallPayments.length,
    avgIntervalDays: finish(avgIntervalDays, 1),
    monthlyRate
  };
};
const riskLevel = (score) => {
  if (score >= 85) return '高度疑似持续性放贷吃息';
  if (score >= 70) return '高度疑似单笔放贷获利';
  if (score >= 50) return '需要结合借条、合同、聊天记录核实';
  return '普通资金往来可能性较高';
};

const DATA_FIELDS = ["id","account_name","account","card_number","id_card","phone","debit_credit_flag","transaction_type","transaction_time","transaction_timestamp","amount","balance","opponent_name","opponent_card_number","opponent_account","opponent_id_card","opponent_bank","summary","remark","sub_serial_number","trading_outlet","subject_code","teller_code","subject_name","branch_name","sub_account","serial_number","merchant","bank_name","ip_address","mac_address","device_info","currency","open_date","open_org_code","open_org_name","account_status","machine_time","transaction_code","ticket_number","channel","service_interface","terminal_number","event_number"];
const OUTPUT_KEYS = ["index","clueType","borrowerName","matchType","lenderNames","repaymentReceiverNames","relatedAccounts","principalCount","principalAmount","principalOutTime","repaymentCount","repaymentAmount","repaymentTime","suspectedInterest","periodicInterest","periodicInterestPattern","monthlyRateText","interestRateText","annualizedRateText","durationText","loanCycle","fundPath","firstPrincipalTime","lastPrincipalTime","firstRepaymentTime","lastRepaymentTime","evidenceTags","hitRules","riskScore","riskLevel","suggestedMaterials","rowIds","clue_type","borrower_name","match_type","principal_amount","repayment_amount","suspected_interest","fund_path","risk_score","risk_level","row_ids"];
const NUMBER_KEYS = new Set(["index","principalCount","principalAmount","repaymentCount","repaymentAmount","suspectedInterest","riskScore","principal_amount","repayment_amount","suspected_interest","risk_score"]);
const readBankRows = (params, maxRows) => {
  const rows = [];
  let cursor = null;
  do {
    if (sdk.progress.isCancelled()) throw new Error('[CANCELLED] analysis cancelled');
    const page = sdk.data.queryPage({
      dataType: 'bank',
      fields: DATA_FIELDS,
      cursor,
      limit: Math.min(1000, maxRows - rows.length),
      sort: [{ field: 'id', direction: 'asc' }]
    });
    rows.push(...page.rows);
    cursor = rows.length < maxRows ? (page.nextCursor || null) : null;
  } while (cursor);
  const start = params.startDate ? toMs(params.startDate) : 0;
  const end = params.endDate ? toMs(params.endDate + ' 23:59:59') : Number.POSITIVE_INFINITY;
  return rows.filter(row => {
    const value = toMs(row.transaction_time);
    return (!start || value >= start) && value <= end;
  });
};
const scalar = value => {
  if (value === null || value === undefined) return null;
  if (['string', 'number', 'boolean'].includes(typeof value)) return value;
  return JSON.stringify(value);
};
const writeResults = (rows, analyzedRows) => {
  const toOutputKey = key => key.replace(/[A-Z]/g, letter => '_' + letter.toLowerCase());
  const outputKeys = Array.from(new Set(OUTPUT_KEYS.map(toOutputKey)));
  const numberOutputKeys = new Set(Array.from(NUMBER_KEYS).map(toOutputKey));
  const dataset = sdk.output.createDataset({
    name: 'results',
    label: "放贷吃息线索",
    columns: outputKeys.map(key => ({
      key,
      label: key,
      type: numberOutputKeys.has(key) ? 'number' : 'text'
    }))
  });
  const values = rows.map(row => {
    const result = {};
    OUTPUT_KEYS.forEach(key => { result[toOutputKey(key)] = scalar(row[key]); });
    Object.assign(result, {
      clue_type: row.clueType,
      borrower_name: row.borrowerName,
      match_type: row.matchType,
      principal_amount: row.principalAmount,
      repayment_amount: row.repaymentAmount,
      suspected_interest: row.suspectedInterest,
      fund_path: row.fundPath,
      risk_score: row.riskScore,
      risk_level: row.riskLevel,
      row_ids: JSON.stringify(row.rowIds || [])
    });
    return result;
  });
  for (let offset = 0; offset < values.length; offset += 500) {
    sdk.output.appendPage({ datasetId: dataset.datasetId, rows: values.slice(offset, offset + 500) });
  }
  sdk.progress.report({ percent: 100, message: '分析完成' });
  return {
    summary: { matchedCount: values.length, analyzedRows },
    datasets: [{ datasetId: dataset.datasetId, name: 'results', label: "放贷吃息线索" }]
  };
};

module.exports = { run(input) {
  const params = {
    ...(input.params || {}),
    cardNumbers: input.selection?.bankCards || [],
    subjects: (input.selection?.subjects || []).map(subject => ({ ...subject, bankCards: [] }))
  };
  const selection = buildSelection(params);
  splitTokens(params.lenderAccountGroup || params.lender_account_group).forEach((token) => {
    selection.selectedNames.add(token);
    selection.selectedCards.add(token);
  });
  const borrowerGroup = buildBorrowerGroup(params);
    const minAmount = Math.max(0, Number(params.minAmount || 0));
    const minInterestRate = Math.max(0, Number(params.minInterestRate ?? 3));
    const maxRepaymentMs = Math.max(1, Number(params.maxRepaymentMonths || 24)) * 31 * DAY_MS;
    const referenceAnnualRate = Math.max(0, Number(params.referenceAnnualRate || 36));
    const maxRows = Math.max(1000, Math.min(500000, Number(params.maxRows || 300000)));
  const sourceRows = readBankRows(params, maxRows);
    const groups = new Map();

    sourceRows.forEach((row) => {
      const normalized = {
        ...row,
        _timeMs: toMs(row.transaction_time),
        _amount: amount(row.amount),
        _direction: getDirection(row),
        _card: getCard(row),
        _accountName: text(row.account_name),
        _opponentName: text(row.opponent_name),
        _opponentAccount: getOpponentAccount(row),
        _content: getContent(row)
      };
      if (!normalized._timeMs || normalized._amount < minAmount || !normalized._direction) return;
      if (!isSelectedRow(normalized, selection) || !normalized._opponentName) return;

      const borrower = borrowerKey(normalized, borrowerGroup);
      if (!groups.has(borrower)) {
        groups.set(borrower, {
          borrower,
          borrowerGroupLabel: borrowerGroup.tokens.length && rowMatchesTokens(normalized, borrowerGroup.tokens) ? borrower : '',
          principals: [],
          repayments: []
        });
      }
      const group = groups.get(borrower);
      if (!group.borrowerGroupLabel && borrowerGroup.tokens.length && rowMatchesTokens(normalized, borrowerGroup.tokens)) {
        group.borrowerGroupLabel = borrower;
      }
      if (normalized._direction === 'out') group.principals.push(normalized);
      if (normalized._direction === 'in') group.repayments.push(normalized);
    });

    const results = [];
    groups.forEach((group) => {
      const principals = group.principals.sort((a, b) => a._timeMs - b._timeMs);
      const repayments = group.repayments.sort((a, b) => a._timeMs - b._timeMs);
      if (principals.length === 0 || repayments.length === 0) return;

      const firstPrincipalMs = principals[0]._timeMs;
      const eligibleRepayments = repayments.filter((row) =>
        row._timeMs >= firstPrincipalMs && row._timeMs <= firstPrincipalMs + maxRepaymentMs);
      if (eligibleRepayments.length === 0) return;

      const lastRepaymentMs = eligibleRepayments[eligibleRepayments.length - 1]._timeMs;
      const eligiblePrincipals = principals.filter((row) => row._timeMs <= lastRepaymentMs);
      const principalAmount = eligiblePrincipals.reduce((sum, row) => sum + row._amount, 0);
      const repaymentAmount = eligibleRepayments.reduce((sum, row) => sum + row._amount, 0);
      if (principalAmount <= 0) return;

      const periodicInterest = detectPeriodicInterest(eligibleRepayments, principalAmount);
      const hasPrincipalReturn = repaymentAmount >= principalAmount
        || eligibleRepayments.some((row) => row._amount >= principalAmount * 0.8);
      const suspectedInterest = repaymentAmount > principalAmount
        ? repaymentAmount - principalAmount
        : periodicInterest.amount;
      const interestRate = principalAmount > 0 ? suspectedInterest / principalAmount * 100 : 0;
      if (suspectedInterest <= 0 || interestRate < minInterestRate) return;

      const durationDays = Math.max(1, (lastRepaymentMs - firstPrincipalMs) / DAY_MS);
      const annualizedRate = interestRate / durationDays * 365;
      const accountMatch = accountMatched(eligiblePrincipals, eligibleRepayments);
      const lenderNames = unique(eligiblePrincipals.map((row) => selectedName(row, selection)));
      const repaymentNames = unique(eligibleRepayments.map((row) => selectedName(row, selection)));
      const principalCards = unique(eligiblePrincipals.map((row) => row._card));
      const repaymentCards = unique(eligibleRepayments.map((row) => row._card));
      const borrowerNames = unique(eligiblePrincipals.concat(eligibleRepayments).map((row) => row._opponentName));
      const borrowerAccounts = unique(eligiblePrincipals.concat(eligibleRepayments).map((row) => row._opponentAccount));
      const keywords = matchedKeywords(eligiblePrincipals.concat(eligibleRepayments));
      const bypassed = lenderNames.join('|') !== repaymentNames.join('|')
        || principalCards.join('|') !== repaymentCards.join('|')
        || !accountMatch
        || borrowerAccounts.length > 1
        || borrowerNames.length > 1;
      const tags = ['同户名借款方'];
      const hitRules = ['存在大额疑似本金流出'];
      if (eligiblePrincipals.length > 1) tags.push('多笔本金/追加本金');
      if (eligibleRepayments.length > 1) tags.push('多笔回款');
      if (hasPrincipalReturn) hitRules.push('后续存在对应本金回流');
      if (repaymentAmount > principalAmount) {
        tags.push('本息合并回流');
        hitRules.push('回款总额明显大于本金');
      }
      if (periodicInterest.detected) {
        tags.push(periodicInterest.label);
        hitRules.push('存在周期性利息收入');
      }
      if (keywords.length) {
        tags.push('摘要命中借贷/收益关键词');
        hitRules.push(`摘要关键词：${keywords.join('、')}`);
      }
      if (eligiblePrincipals.length + eligibleRepayments.length >= 3) hitRules.push('同一对象多次借还');
      tags.push(accountMatch ? '对方账号一致' : '对方账号未强制匹配');
      if (bypassed) {
        tags.push('跨对象或跨账户回款');
        tags.push('亲属/中间人/公司账户绕道');
        hitRules.push('通过亲属、中间人、公司账户绕道');
      }
      if (referenceAnnualRate > 0 && annualizedRate > referenceAnnualRate) tags.push('年化收益偏高');

      const riskScore = Math.min(100, Math.round(
        20
        + (hasPrincipalReturn ? 20 : 0)
        + (repaymentAmount > principalAmount ? 20 : 0)
        + (periodicInterest.detected ? 15 : 0)
        + (keywords.length ? 10 : 0)
        + (eligiblePrincipals.length + eligibleRepayments.length >= 3 ? 10 : 0)
        + (bypassed ? 5 : 0)
      ));
      const principalOutTime = `${dateText(eligiblePrincipals[0].transaction_time)} 至 ${dateText(eligiblePrincipals[eligiblePrincipals.length - 1].transaction_time)}`;
      const repaymentTime = `${dateText(eligibleRepayments[0].transaction_time)} 至 ${dateText(eligibleRepayments[eligibleRepayments.length - 1].transaction_time)}`;
      const loanCycle = `${repaymentWindowType(durationDays)} / ${monthDiffText(firstPrincipalMs, lastRepaymentMs)}`;
      const fundPath = `${lenderNames.join('、')} -> ${borrowerNames.join('、') || group.borrower} -> ${repaymentNames.join('、')}`;

      results.push({
        clueType: periodicInterest.detected ? '疑似持续性放贷吃息' : '疑似放贷吃息',
        borrowerName: borrowerDisplayName(group),
        matchType: eligiblePrincipals.length === 1 && eligibleRepayments.length === 1 ? '单笔匹配' : '汇总匹配',
        lenderNames: lenderNames.join('、'),
        repaymentReceiverNames: repaymentNames.join('、'),
        relatedAccounts: unique(principalCards.concat(repaymentCards, borrowerAccounts)).join('、'),
        principalCount: eligiblePrincipals.length,
        principalAmount: finish(principalAmount),
        principalOutTime,
        repaymentCount: eligibleRepayments.length,
        repaymentAmount: finish(repaymentAmount),
        repaymentTime,
        suspectedInterest: finish(suspectedInterest),
        periodicInterest: periodicInterest.detected ? '是' : '否',
        periodicInterestPattern: periodicInterest.detected ? `${periodicInterest.label}，${periodicInterest.count}笔` : '-',
        monthlyRateText: rateText(periodicInterest.monthlyRate || (interestRate / Math.max(1, durationDays / 30))),
        interestRateText: rateText(interestRate),
        annualizedRateText: rateText(annualizedRate),
        durationText: monthDiffText(firstPrincipalMs, lastRepaymentMs),
        loanCycle,
        fundPath,
        firstPrincipalTime: dateText(eligiblePrincipals[0].transaction_time),
        lastPrincipalTime: dateText(eligiblePrincipals[eligiblePrincipals.length - 1].transaction_time),
        firstRepaymentTime: dateText(eligibleRepayments[0].transaction_time),
        lastRepaymentTime: dateText(eligibleRepayments[eligibleRepayments.length - 1].transaction_time),
        evidenceTags: tags.join('、'),
        hitRules: hitRules.join('、'),
        riskScore,
        riskLevel: riskLevel(riskScore),
        suggestedMaterials: SUGGESTED_MATERIALS,
        rowIds: eligiblePrincipals.concat(eligibleRepayments)
          .map((row) => row.id)
          .filter((id) => id !== undefined && id !== null)
      });
    });

    const output = results
      .sort((a, b) => b.riskScore - a.riskScore || b.suspectedInterest - a.suspectedInterest)
      .slice(0, 1000)
      .map((row, index) => ({ index: index + 1, ...row }));
  return writeResults(output, sourceRows.length);
} };
