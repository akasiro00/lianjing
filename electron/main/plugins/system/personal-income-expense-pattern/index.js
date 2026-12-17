
const config = {"mode":"income_expense","dataSources":[{"dataType":"bank","table":"bank_transactions","fields":["id","account_name","account","card_number","id_card","phone","debit_credit_flag","transaction_type","transaction_time","transaction_timestamp","amount","balance","opponent_name","opponent_card_number","opponent_account","opponent_id_card","opponent_bank","summary","remark","sub_serial_number","trading_outlet","subject_code","teller_code","subject_name","branch_name","sub_account","serial_number","merchant","bank_name","ip_address","mac_address","device_info","currency","open_date","open_org_code","open_org_name","account_status","machine_time","transaction_code","ticket_number","channel","service_interface","terminal_number","event_number"]}],"columns":[{"key":"index","label":"序号","format":"number"},{"key":"subject_key","label":"分析对象标识"},{"key":"subject_name","label":"对象"},{"key":"card_number","label":"卡号/账号"},{"key":"group_name","label":"规律分组"},{"key":"category","label":"收支类别"},{"key":"transaction_count","label":"交易笔数","format":"number"},{"key":"income_count","label":"收入笔数","format":"number"},{"key":"income_amount","label":"收入金额","format":"currency"},{"key":"expense_count","label":"支出笔数","format":"number"},{"key":"expense_amount","label":"支出金额","format":"currency"},{"key":"total_amount","label":"合计金额","format":"currency"},{"key":"net_amount","label":"净额","format":"currency"},{"key":"amount_ratio","label":"金额占比","format":"percent"}]};
const text = value => String(value ?? '').trim();
const number = value => {
  const parsed = Number(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
};
const time = value => {
  const parsed = new Date(String(value || '').replace(/-/g, '/')).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
};
const direction = row => {
  const flag = text(row.debit_credit_flag || row.transaction_type).toLowerCase();
  if (['d','debit','dr','out'].includes(flag)) return 'out';
  if (['c','credit','cr','in'].includes(flag)) return 'in';
  if (['出','支','借','取','消费','转出','debit'].some(item => flag.includes(item))) return 'out';
  if (['入','进','贷','存','收入','转入','credit'].some(item => flag.includes(item))) return 'in';
  return Number(row.amount) < 0 ? 'out' : 'in';
};
const scalar = value => value === null || value === undefined
  ? null
  : (['string','number','boolean'].includes(typeof value) ? value : JSON.stringify(value));
const readAll = source => {
  const rows = [];
  let cursor = null;
  do {
    if (sdk.progress.isCancelled()) throw new Error('[CANCELLED] system algorithm cancelled');
    const page = sdk.data.queryPage({
      dataType: source.dataType,
      fields: source.fields,
      cursor,
      limit: 1000,
      sort: [{ field: 'id', direction: 'asc' }]
    });
    rows.push(...page.rows);
    cursor = page.nextCursor || null;
  } while (cursor);
  return rows;
};
module.exports = { run(input) {
  const data = Object.fromEntries(config.dataSources.map(source => [source.dataType, readAll(source)]));
  const params = input.params || {};
  const selectedNames = new Set((input.selection?.subjects || []).map(subject => text(subject.name)).filter(Boolean));
  const bank = data.bank || [];
  const selectedCards = new Set((input.selection?.bankCards || []).map(text).filter(Boolean));
  const ownerByCard = new Map();
  bank.forEach(row => {
    const card = text(row.card_number || row.account);
    if (card && selectedCards.has(card) && !ownerByCard.has(card)) ownerByCard.set(card, text(row.account_name) || card);
  });
  selectedCards.forEach(card => { if (!ownerByCard.has(card)) ownerByCard.set(card, card); });
  const rowsToIdText = values => JSON.stringify(Array.from(new Set(values
    .map(value => value && typeof value === 'object' ? value.id : value)
    .filter(value => value !== null && value !== undefined && text(value)))));
  let rows = [];
  if (config.mode === 'account_change') {
    const groups = new Map();
    bank.forEach(row => {
      const account = text(row.card_number || row.account);
      const at = time(row.transaction_time);
      if (!account || !at) return;
      if (!groups.has(account)) groups.set(account, {
        account_name: text(row.account_name), card_number: account,
        first_time: at, last_time: at, first_text: text(row.transaction_time), last_text: text(row.transaction_time),
        transaction_count: 0, total_amount: 0, source_rows: [],
      });
      const group = groups.get(account);
      group.transaction_count += 1; group.total_amount += number(row.amount); group.source_rows.push(row);
      if (at < group.first_time) { group.first_time = at; group.first_text = text(row.transaction_time); }
      if (at > group.last_time) { group.last_time = at; group.last_text = text(row.transaction_time); }
    });
    const anchorText = text(params.anchorDate) || new Date().toISOString().slice(0, 10);
    const anchor = time(anchorText); const end = anchor + Math.max(0, Number(params.daysAfter || 0)) * 86400000;
    rows = Array.from(groups.values())
      .filter(group => group.transaction_count >= Number(params.minCount || 1) && group.total_amount >= Number(params.minAmount || 0))
      .flatMap(group => {
        const result = [];
        if (group.first_time >= anchor && group.first_time <= end) result.push({
          index: 0, status_label: '新增', account_name: group.account_name, card_number: group.card_number,
          anchor_date: anchorText, transaction_count: group.transaction_count, total_amount: group.total_amount,
          row_ids: rowsToIdText(group.source_rows),
        });
        if (group.last_time < anchor) result.push({
          index: 0, status_label: '消失', account_name: group.account_name, card_number: group.card_number,
          anchor_date: anchorText, transaction_count: group.transaction_count, total_amount: group.total_amount,
          row_ids: rowsToIdText(group.source_rows),
        });
        return result;
      }).map((row, index) => ({ ...row, index: index + 1 }));
  } else if (config.mode === 'income_expense') {
    const categoryOrder = ['工资类', '投资类', '贷款类', '现金类', '车房买卖类', '公司类', '个人类', '日常消费类', '其他类'];
    const groups = new Map();
    const selectedCardSet = new Set((input.selection?.bankCards || []).map(text).filter(Boolean));
    const claimedCards = new Set();
    const reportSubjects = [];
    (input.selection?.subjects || []).forEach((subject, index) => {
      const name = text(subject.name) || `对象${index + 1}`;
      const declaredCards = Array.isArray(subject.bankCards) ? subject.bankCards.map(text) : [];
      const inferredCards = Array.from(selectedCardSet).filter(card => ownerByCard.get(card) === name);
      const cards = Array.from(new Set(declaredCards.concat(inferredCards)))
        .filter(card => selectedCardSet.has(card) && !claimedCards.has(card));
      cards.forEach(card => claimedCards.add(card));
      reportSubjects.push({ key: `${text(subject.type) || 'other'}:${text(subject.id) || index + 1}`, name, cards });
    });
    selectedCardSet.forEach(card => {
      if (claimedCards.has(card)) return;
      reportSubjects.push({ key: `bankCard:${card}`, name: ownerByCard.get(card) || card, cards: [card] });
    });
    const subjectByCard = new Map();
    const subjectByName = new Map();
    reportSubjects.forEach(subject => {
      subject.cards.forEach(card => subjectByCard.set(card, subject));
      if (!subjectByName.has(subject.name)) subjectByName.set(subject.name, subject);
    });
    const subjectOrder = new Map(reportSubjects.map((subject, index) => [subject.key, index]));
    const isLikelyPerson = value => {
      const name = text(value).replace(/[\s()（）]/g, '');
      if (!name || /银行|公司|有限|集团|企业|商行|商店|超市|酒店|餐饮|医院|药店|学校|学院|政府|财政|税务|保险|基金|证券|支付|科技|工程|中心|厂|合作社|委员会|事务所/.test(name)) return false;
      return /^[\u3400-\u9fff·*xX某]{2,8}$/.test(name) || /^[a-z]+(?:[ .'-][a-z]+){1,4}$/i.test(name);
    };
    const classify = row => {
      const value = [row.summary, row.remark, row.transaction_type, row.opponent_name, row.opponent_account,
        row.opponent_bank, row.merchant, row.subject_name, row.trading_outlet, row.channel]
        .map(text).filter(Boolean).join(' ').toLowerCase();
      if (/工资|薪资|薪酬|薪金|奖金|绩效|津贴|补贴|代发|劳务报酬|劳务费|salary|payroll/.test(value)) return '工资类';
      if (/贷款|借款|还款|放款|转贷|续贷|按揭|房贷|车贷|消费贷|现金贷|信贷|借贷|归还本金|偿还本金/.test(value)) return '贷款类';
      if (/投资|理财|基金|证券|股票|股权|分红|红利|信托|期货|债券|保险|保费|年金|定期存款|利息收入|investment/.test(value)) return '投资类';
      if (/现金|取现|提现|存现|现钞|atm|cash|柜面取款|现金存入|现金支取/.test(value)) return '现金类';
      if (/购房|买房|售房|卖房|房款|房产|不动产|购车|买车|售车|卖车|车款|二手车/.test(value)) return '车房买卖类';
      if (/消费|购物|餐饮|外卖|饭店|酒店|超市|商场|便利店|加油|停车|水费|电费|燃气|话费|通讯|快递|物业|医疗|医院|药店|学费|教育|旅游|出行|打车|滴滴|美团|网联|快捷支付|扫码支付|网络支付|协议付款|pos消费/.test(value)) return '日常消费类';
      if (/公司|有限公司|集团|企业|商贸|科技|工程|事务所|合作社|经营部|厂|货款|进货|采购|经营款|对公|公对公/.test(value)) return '公司类';
      if (/个人转账|亲友|朋友|家人/.test(value) || isLikelyPerson(row.opponent_name)) return '个人类';
      return '其他类';
    };
    const startDate = text(params.startDate);
    const endDate = text(params.endDate);
    bank.filter(row => {
      if (number(row.amount) < Number(params.minAmount || 0)) return false;
      const date = text(row.transaction_time).slice(0, 10);
      if (startDate && date && date < startDate) return false;
      if (endDate && date && date > endDate) return false;
      return true;
    }).forEach(row => {
      const year = text(row.transaction_time).match(/(?:^|\D)((?:19|20)\d{2})(?:\D|$)/)?.[1] || '未知';
      const category = classify(row);
      const card = text(row.card_number || row.account);
      const accountName = text(row.account_name);
      let reportSubject = subjectByCard.get(card) || subjectByName.get(accountName);
      if (!reportSubject && reportSubjects.length === 1) reportSubject = reportSubjects[0];
      if (!reportSubject) {
        const fallbackKey = card ? `bankCard:${card}` : `accountName:${accountName || 'unknown'}`;
        reportSubject = { key: fallbackKey, name: accountName || card || '未命名对象', cards: card ? [card] : [] };
        reportSubjects.push(reportSubject);
        subjectOrder.set(reportSubject.key, subjectOrder.size);
        if (card) subjectByCard.set(card, reportSubject);
        if (accountName && !subjectByName.has(accountName)) subjectByName.set(accountName, reportSubject);
      }
      const key = reportSubject.key + '|' + category + '|' + year;
      if (!groups.has(key)) groups.set(key, {
        subject_key: reportSubject.key, subject_name: reportSubject.name, card_numbers: new Set(), account_name: accountName,
        bank_name: text(row.bank_name), group_name: category,
        category, year, transaction_count: 0,
        income_count: 0, income_amount: 0, expense_count: 0, expense_amount: 0, source_rows: [],
      });
      const group = groups.get(key); const amountValue = number(row.amount); group.transaction_count += 1; group.source_rows.push(row);
      if (card) group.card_numbers.add(card);
      if (direction(row) === 'out') { group.expense_count += 1; group.expense_amount += amountValue; }
      else { group.income_count += 1; group.income_amount += amountValue; }
    });
    const totalsByCategory = new Map();
    Array.from(groups.values()).forEach(group => {
      const key = group.subject_key + '|' + group.category;
      if (!totalsByCategory.has(key)) totalsByCategory.set(key, { income: 0, expense: 0 });
      const totals = totalsByCategory.get(key);
      totals.income += group.income_amount;
      totals.expense += group.expense_amount;
    });
    rows = Array.from(groups.values())
      .sort((a, b) => (subjectOrder.get(a.subject_key) || 0) - (subjectOrder.get(b.subject_key) || 0)
        || categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category)
        || (a.year === '未知' ? 1 : b.year === '未知' ? -1 : a.year.localeCompare(b.year)))
      .map((group, index) => {
        const totals = totalsByCategory.get(group.subject_key + '|' + group.category) || { income: 0, expense: 0 };
        return {
          ...group, card_number: Array.from(group.card_numbers).join('、'), card_numbers: undefined,
          index: index + 1, net_amount: group.income_amount - group.expense_amount,
          total_amount: group.income_amount + group.expense_amount,
          income_ratio: totals.income ? group.income_amount / totals.income : 0,
          expense_ratio: totals.expense ? group.expense_amount / totals.expense : 0,
          row_ids: rowsToIdText(group.source_rows),
        };
      });
  } else if (config.mode === 'cash_relation') {
    const cashPattern = /取现|现金支取|现金取款|柜面取款|atm|cashs*withdrawal/i;
    const isCash = row => direction(row) === 'out' && cashPattern.test([
      row.summary, row.remark, row.transaction_type, row.opponent_name, row.trading_outlet,
    ].map(text).join(' '));
    const transfers = bank.filter(row => direction(row) === 'out' && !isCash(row) && time(row.transaction_time));
    const cashRows = bank.filter(row => isCash(row) && time(row.transaction_time));
    const tolerance = Math.max(0, Number(params.amountTolerance || 100));
    const windowHours = Math.max(1, Number(params.windowHours || 24));
    const windowMode = text(params.windowMode || 'after');
    const withinWindow = (transferAt, cashAt) => {
      if (windowMode === 'same_day') return new Date(transferAt).toISOString().slice(0, 10) === new Date(cashAt).toISOString().slice(0, 10);
      const diff = cashAt - transferAt;
      return windowMode === 'around' ? Math.abs(diff) <= windowHours * 3600000 : diff >= 0 && diff <= windowHours * 3600000;
    };
    const counterpartMatches = (transfer, cash) => {
      const targetCard = text(transfer.opponent_card_number || transfer.opponent_account);
      const targetName = text(transfer.opponent_name);
      const cashCard = text(cash.card_number || cash.account);
      const cashName = text(cash.account_name);
      return (!targetCard && !targetName) || targetCard === cashCard || (targetName && targetName === cashName);
    };
    transfers.forEach(transfer => cashRows.forEach(cash => {
      if (transfer.id === cash.id || !counterpartMatches(transfer, cash)) return;
      const transferAt = time(transfer.transaction_time); const cashAt = time(cash.transaction_time);
      const amountDiff = Math.abs(number(transfer.amount) - number(cash.amount));
      if (!withinWindow(transferAt, cashAt) || amountDiff > tolerance) return;
      const timeDiff = Math.round(Math.abs(cashAt - transferAt) / 60000);
      const riskScore = Math.max(0, Math.min(100, Math.round(95 - amountDiff / Math.max(tolerance || 1, 1) * 15 - timeDiff / 120)));
      rows.push({
        relation_type: '单笔转出-单笔取现', transfer_subject: text(transfer.account_name),
        transfer_card: text(transfer.card_number || transfer.account), transfer_time: transfer.transaction_time,
        transfer_amount: number(transfer.amount),
        transfer_opponent: text(transfer.opponent_name || transfer.opponent_account || transfer.opponent_card_number) || '对方未知',
        cash_subject: text(cash.account_name), cash_card: text(cash.card_number || cash.account),
        cash_time: cash.transaction_time, cash_amount: number(cash.amount), time_diff_minutes: timeDiff,
        amount_diff: amountDiff, confidence: riskScore >= 85 ? '高' : (riskScore >= 65 ? '中' : '低'), risk_score: riskScore,
        reason: '转出后时间窗口命中；金额差不超过容差；流水摘要识别为取现', row_ids: rowsToIdText([transfer, cash]),
      });
    }));
    rows = rows.sort((a, b) => b.risk_score - a.risk_score || a.amount_diff - b.amount_diff).slice(0, 500);
  } else if (config.mode === 'common_feature') {
    const groups = new Map();
    bank.forEach(row => {
      const card = text(row.card_number || row.account);
      const commonValue = text(row.opponent_name || row.opponent_account || row.opponent_card_number);
      if (!card || !commonValue) return;
      if (!groups.has(commonValue)) groups.set(commonValue, new Map());
      const owners = groups.get(commonValue);
      if (!owners.has(card)) owners.set(card, {
        common_value: commonValue, subject_name: text(row.account_name) || ownerByCard.get(card) || card,
        card_number: card, transaction_count: 0, total_amount: 0, source_rows: [],
      });
      const owner = owners.get(card); owner.transaction_count += 1; owner.total_amount += number(row.amount); owner.source_rows.push(row);
    });
    const minDegree = Math.max(2, Number(params.minDegree || 2));
    let groupIndex = 0;
    groups.forEach(owners => {
      if (owners.size < minDegree) return;
      groupIndex += 1;
      owners.forEach(owner => rows.push({
        group_index: groupIndex, common_value: owner.common_value, subject_name: owner.subject_name,
        card_number: owner.card_number, transaction_count: owner.transaction_count, total_amount: owner.total_amount,
        row_ids: rowsToIdText(owner.source_rows),
      }));
    });
  } else if (config.mode === 'mutual') {
    const pairs = new Map();
    const findTargetCard = row => {
      const targetCard = text(row.opponent_card_number || row.opponent_account);
      if (selectedCards.has(targetCard)) return targetCard;
      const targetName = text(row.opponent_name);
      return Array.from(ownerByCard.entries()).find(([, owner]) => owner === targetName)?.[0] || '';
    };
    bank.forEach(row => {
      const sourceCard = text(row.card_number || row.account); const targetCard = findTargetCard(row);
      if (!selectedCards.has(sourceCard) || !targetCard || sourceCard === targetCard) return;
      const ordered = [sourceCard, targetCard].sort(); const pairKey = ordered.join('|');
      if (!pairs.has(pairKey)) pairs.set(pairKey, {
        subject_a_key: ordered[0], subject_a: ownerByCard.get(ordered[0]) || ordered[0],
        subject_b_key: ordered[1], subject_b: ownerByCard.get(ordered[1]) || ordered[1],
        transaction_count: 0, a_to_b_amount: 0, b_to_a_amount: 0, source_rows: [],
      });
      const pair = pairs.get(pairKey); pair.transaction_count += 1; pair.source_rows.push(row);
      const goesFromSource = direction(row) === 'out';
      const fromCard = goesFromSource ? sourceCard : targetCard;
      if (fromCard === ordered[0]) pair.a_to_b_amount += number(row.amount); else pair.b_to_a_amount += number(row.amount);
    });
    rows = Array.from(pairs.values())
      .filter(pair => pair.transaction_count >= Math.max(1, Number(params.minDegree || 1)))
      .map(pair => ({ ...pair, row_ids: rowsToIdText(pair.source_rows) }));
  } else if (config.mode === 'fund_report') {
    let income = 0; let expense = 0;
    bank.filter(row => number(row.amount) >= Number(params.minAmount || 0)).forEach(row => {
      if (direction(row) === 'out') expense += number(row.amount); else income += number(row.amount);
    });
    rows = [{
      index: 1, section: '资金概览', metric: '收支汇总', subject: Array.from(selectedNames).join('、') || '所选账户',
      count: bank.length, income_amount: income, expense_amount: expense, net_amount: income - expense,
      total_amount: income + expense, note: '基于当前筛选范围生成', row_ids: rowsToIdText(bank),
    }];
  } else if (config.mode === 'network') {
    const groups = new Map();
    bank.filter(row => number(row.amount) >= Number(params.minAmount || 0)).forEach(row => {
      const sourceName = text(row.account_name || row.card_number || row.account);
      const target = text(row.opponent_name || row.opponent_account || row.opponent_card_number);
      if (!sourceName || !target) return;
      const key = sourceName + '|' + target;
      if (!groups.has(key)) groups.set(key, { source: sourceName, target, count: 0, in_amount: 0, out_amount: 0, source_rows: [] });
      const group = groups.get(key); group.count += 1; group.source_rows.push(row);
      group[direction(row) === 'out' ? 'out_amount' : 'in_amount'] += number(row.amount);
    });
    rows = Array.from(groups.values())
      .filter(group => group.count >= Number(params.minCount || 1))
      .map((group, index) => ({
        ...group, index: index + 1, total_amount: group.in_amount + group.out_amount,
        row_ids: rowsToIdText(group.source_rows),
      }));
  } else if (config.mode === 'large_amount') {
    const threshold = Math.max(0, Number(params.threshold || 50000));
    const modulus = Math.max(1, Number(params.modulus || 10000));
    rows = bank
      .filter(row => number(row.amount) >= threshold && Math.abs(number(row.amount) % modulus) < 0.000001)
      .map(row => ({
        transaction_time: row.transaction_time,
        account_name: row.account_name,
        card_number: row.card_number || row.account,
        amount: number(row.amount),
        opponent_name: row.opponent_name,
        opponent_account: row.opponent_account || row.opponent_card_number,
        summary: row.summary,
        row_id: row.id,
      }));
  } else if (config.mode === 'fast_pass') {
    const groups = new Map();
    bank.forEach(row => {
      const key = text(row.card_number || row.account) + '|' + text(row.transaction_time).slice(0, 10);
      if (!groups.has(key)) groups.set(key, {
        card_number: text(row.card_number || row.account),
        account_name: text(row.account_name),
        date: text(row.transaction_time).slice(0, 10),
        total_in: 0,
        total_out: 0,
        source_rows: [],
      });
      const group = groups.get(key);
      group.source_rows.push(row);
      group[direction(row) === 'out' ? 'total_out' : 'total_in'] += number(row.amount);
    });
    const minAmount = Math.max(0, Number(params.minAmount || 10000));
    const minRatio = Math.max(0, Number(params.matchRatio || 0.9));
    rows = Array.from(groups.values())
      .filter(group => group.total_in >= minAmount
        && group.total_out / Math.max(group.total_in, 1) >= minRatio
        && group.total_out / Math.max(group.total_in, 1) <= 1.2)
      .map(group => ({
        ...group, ratio: Number((group.total_out / group.total_in).toFixed(2)), row_ids: rowsToIdText(group.source_rows),
      }));
  } else if (config.mode === 'companion') {
    const events = [];
    (data.flight_departure || []).forEach(row => events.push({
      key: text(row.flight_date) + '|' + text(row.flight_number), name: text(row.name), detail: '航班 ' + text(row.flight_number)
    }));
    (data.train || []).forEach(row => events.push({
      key: text(row.departure_time) + '|' + text(row.train_number), name: text(row.name), detail: '铁路 ' + text(row.train_number)
    }));
    (data.hotel || []).forEach(row => events.push({
      key: text(row.check_in_time) + '|' + text(row.hotel_name), name: text(row.name), detail: '住宿 ' + text(row.hotel_name)
    }));
    const byEvent = new Map();
    events.filter(event => event.name).forEach(event => {
      if (!byEvent.has(event.key)) byEvent.set(event.key, []);
      byEvent.get(event.key).push(event);
    });
    const pairs = new Map();
    byEvent.forEach(group => {
      const unique = Array.from(new Map(group.map(event => [event.name, event])).values());
      for (let i = 0; i < unique.length; i += 1) {
        for (let j = i + 1; j < unique.length; j += 1) {
          const a = unique[i]; const b = unique[j];
          if (selectedNames.size && !selectedNames.has(a.name) && !selectedNames.has(b.name)) continue;
          const key = [a.name, b.name].sort().join('|');
          if (!pairs.has(key)) pairs.set(key, { person_a: a.name, person_b: b.name, frequency: 0, details: [] });
          const pair = pairs.get(key); pair.frequency += 1; pair.details.push(a.detail);
        }
      }
    });
    rows = Array.from(pairs.values())
      .filter(pair => pair.frequency >= Number(params.minCount || 2))
      .map(pair => ({ ...pair, details: pair.details.join('；') }));
  } else if (config.mode === 'fund_trace' || config.mode === 'short_time') {
    const byCard = new Map();
    bank.forEach(row => {
      const card = text(row.card_number || row.account);
      if (!card || !time(row.transaction_time) || number(row.amount) < Number(params.minAmount || 1000)) return;
      if (!byCard.has(card)) byCard.set(card, []);
      byCard.get(card).push(row);
    });
    const windowMs = Math.max(1, Number(params.windowHours || 24)) * 3600000;
    const minRatio = Math.max(0, Number(params.minRatio || 0.8));
    const maxRatio = Math.max(minRatio, Number(params.maxRatio || 1.2));
    byCard.forEach((cardRows, card) => {
      const ordered = cardRows.slice().sort((a, b) => time(a.transaction_time) - time(b.transaction_time));
      ordered.filter(row => direction(row) === 'in').forEach(inRow => {
        ordered.filter(row => direction(row) === 'out').forEach(outRow => {
          const gap = time(outRow.transaction_time) - time(inRow.transaction_time);
          const ratio = number(outRow.amount) / Math.max(number(inRow.amount), 1);
          if (gap <= 0 || gap > windowMs || ratio < minRatio || ratio > maxRatio) return;
          if (config.mode === 'fund_trace') {
            rows.push({
              index: 0,
              source: text(inRow.opponent_name || inRow.opponent_account),
              via_account: text(inRow.account_name) + ' / ' + card,
              target: text(outRow.opponent_name || outRow.opponent_account),
              path_text: text(inRow.opponent_name || inRow.opponent_account) + ' -> ' + text(inRow.account_name || card)
                + ' -> ' + text(outRow.opponent_name || outRow.opponent_account),
              in_time: inRow.transaction_time, out_time: outRow.transaction_time,
              time_gap: Math.round(gap / 60000) + '分钟', in_amount: number(inRow.amount), out_amount: number(outRow.amount),
              ratio: Number(ratio.toFixed(2)), depth: 1,
              confidence: Math.max(0, Math.round((1 - Math.abs(1 - ratio)) * 100)),
              row_ids: rowsToIdText([inRow, outRow]),
            });
          } else {
            rows.push({
              index: 0, card_number: card, income_time: inRow.transaction_time, expense_time: outRow.transaction_time,
              income_amount: number(inRow.amount), expense_amount: number(outRow.amount), ratio: Number(ratio.toFixed(2)),
              row_ids: rowsToIdText([inRow, outRow]),
            });
          }
        });
      });
    });
    rows = rows.slice(0, 1000).map((row, index) => ({ ...row, index: index + 1 }));
  } else if (config.mode === 'lending') {
    const groups = new Map();
    bank.filter(row => number(row.amount) >= Number(params.minAmount || 10000)).forEach(row => {
      const opponent = text(row.opponent_name || row.opponent_account || row.opponent_card_number);
      if (!opponent) return;
      if (!groups.has(opponent)) groups.set(opponent, { opponent, principal: [], repayment: [] });
      groups.get(opponent)[direction(row) === 'out' ? 'principal' : 'repayment'].push(row);
    });
    groups.forEach(group => {
      if (!group.principal.length || !group.repayment.length) return;
      const principalAmount = group.principal.reduce((sum, row) => sum + number(row.amount), 0);
      const repaymentAmount = group.repayment.reduce((sum, row) => sum + number(row.amount), 0);
      const interest = repaymentAmount - principalAmount;
      const rate = principalAmount ? interest / principalAmount * 100 : 0;
      if (interest <= 0 || rate < Number(params.minInterestRate || 3)) return;
      rows.push({
        index: 0, clue_type: '疑似放贷吃息', borrower_name: group.opponent,
        match_type: group.principal.length > 1 || group.repayment.length > 1 ? '汇总匹配' : '单笔匹配',
        lender_names: Array.from(selectedNames).join('、') || text(group.principal[0].account_name),
        repayment_receiver_names: Array.from(selectedNames).join('、') || text(group.repayment[0].account_name),
        related_accounts: text(group.principal[0].card_number || group.principal[0].account),
        principal_count: group.principal.length, principal_amount: principalAmount,
        principal_out_time: group.principal[0].transaction_time,
        repayment_count: group.repayment.length, repayment_amount: repaymentAmount,
        repayment_time: group.repayment[group.repayment.length - 1].transaction_time,
        suspected_interest: interest, interest_rate_text: rate.toFixed(2) + '%',
        fund_path: (Array.from(selectedNames).join('、') || '所选对象') + ' -> ' + group.opponent + ' -> 所选对象',
        risk_score: Math.min(100, Math.round(60 + rate)), risk_level: rate >= 10 ? '高度疑似' : '需关注',
        row_ids: rowsToIdText(group.principal.concat(group.repayment)),
      });
    });
    rows = rows.map((row, index) => ({ ...row, index: index + 1 }));
  } else if (config.mode === 'collision') {
    const groups = new Map();
    const mode = text(params.mode || 'all');
    bank.filter(row => number(row.amount) >= Number(params.minAmount || 0)).forEach(row => {
      const day = text(row.transaction_time).slice(0, 10);
      const place = text(row.trading_outlet || row.branch_name || row.teller_code || row.terminal_number);
      const amountKey = Math.round(number(row.amount) / Math.max(1, Number(params.amountTolerance || 1)));
      const keys = [];
      if (mode === 'all' || mode === 'same_day_location') keys.push(['同天地点', day + ' / ' + place]);
      if (mode === 'all' || mode === 'same_counter') keys.push(['同柜台', day + ' / ' + place]);
      if (mode === 'all' || mode === 'same_day_amount') keys.push(['同天同金额', day + ' / ' + amountKey]);
      keys.forEach(([typeName, keyValue]) => {
        const key = typeName + '|' + keyValue;
        if (!groups.has(key)) groups.set(key, { collision_type: typeName, collision_key: keyValue, rows: [] });
        groups.get(key).rows.push(row);
      });
    });
    groups.forEach(group => {
      const people = Array.from(new Set(group.rows.map(row => text(row.account_name || row.card_number || row.account)).filter(Boolean)));
      if (people.length < Number(params.minPeople || 2)) return;
      const cards = Array.from(new Set(group.rows.map(row => text(row.card_number || row.account)).filter(Boolean)));
      rows.push({
        index: 0, collision_type: group.collision_type, collision_key: group.collision_key,
        involved_people: people.join('、'), people_count: people.length, cards: cards.join('、'), card_count: cards.length,
        transaction_count: group.rows.length,
        total_amount: group.rows.reduce((sum, row) => sum + number(row.amount), 0),
        max_amount: Math.max(...group.rows.map(row => number(row.amount))),
        row_ids: rowsToIdText(group.rows),
      });
    });
    rows = rows.map((row, index) => ({ ...row, index: index + 1 }));
  } else if (config.mode === 'pending') {
    const groups = new Map();
    bank.filter(row => number(row.amount) >= Number(params.minAmount || 0)).forEach(row => {
      const account = text(row.opponent_account || row.opponent_card_number);
      const name = text(row.opponent_name);
      if (!account && !name) return;
      const key = account || name;
      if (!groups.has(key)) groups.set(key, {
        opponent_account: account, opponent_name: name, transaction_count: 0, total_amount: 0, source_rows: [],
      });
      const group = groups.get(key); group.transaction_count += 1; group.total_amount += number(row.amount); group.source_rows.push(row);
    });
    rows = Array.from(groups.values())
      .filter(group => group.transaction_count >= Number(params.minCount || 100))
      .map(group => ({ ...group, row_ids: rowsToIdText(group.source_rows) }));
  } else if (config.mode === 'same_counter') {
    const groups = new Map();
    bank.filter(row => number(row.amount) >= Number(params.minAmount || 0)).forEach(row => {
      const counter = text(row.teller_code || row.terminal_number || row.trading_outlet);
      if (!counter) return;
      const key = counter + '|' + text(row.transaction_time).slice(0, 10);
      if (!groups.has(key)) groups.set(key, { counter, rows: [] });
      groups.get(key).rows.push(row);
    });
    groups.forEach(group => {
      const people = Array.from(new Set(group.rows.map(row => text(row.account_name || row.card_number || row.account)).filter(Boolean)));
      if (group.rows.length < Number(params.minCount || 2) || people.length < Number(params.minPeople || 1)) return;
      const ordered = group.rows.slice().sort((a, b) => time(a.transaction_time) - time(b.transaction_time));
      rows.push({
        index: 0, counter_code: group.counter, outlet_name: text(group.rows[0].trading_outlet || group.rows[0].branch_name),
        time_range: text(ordered[0].transaction_time) + ' - ' + text(ordered[ordered.length - 1].transaction_time),
        participants: people.join('、'), people_count: people.length, transaction_count: group.rows.length,
        total_amount: group.rows.reduce((sum, row) => sum + number(row.amount), 0),
        max_amount: Math.max(...group.rows.map(row => number(row.amount))),
        row_ids: rowsToIdText(group.rows),
      });
    });
    rows = rows.map((row, index) => ({ ...row, index: index + 1 }));
  } else if (config.mode === 'dividend') {
    const byPayerDay = new Map();
    bank.filter(row => direction(row) === 'out' && number(row.amount) >= Number(params.minAmount || 0)).forEach(row => {
      const payer = text(row.account_name || row.card_number || row.account);
      const day = text(row.transaction_time).slice(0, 10);
      const key = payer + '|' + day;
      if (!byPayerDay.has(key)) byPayerDay.set(key, { payer, day, rows: [] });
      byPayerDay.get(key).rows.push(row);
    });
    byPayerDay.forEach(group => {
      const recipients = Array.from(new Set(group.rows.map(row => text(row.opponent_name || row.opponent_account)).filter(Boolean)));
      if (recipients.length < Number(params.minRecipients || 3)) return;
      const total = group.rows.reduce((sum, row) => sum + number(row.amount), 0);
      rows.push({
        index: 0, clue_type: '疑似股东分红', fund_carrier: group.payer, source_names: group.payer,
        batch_date_range: group.day, recipient_names: recipients.join('、'), distribution_objects: recipients.join('、'),
        recipient_count: recipients.length, transaction_count: group.rows.length,
        total_amount: total, distribution_amount: total, distribution_time: group.day,
        amount_pattern: '批量分配', fund_path: group.payer + ' -> ' + recipients.join('、'),
        clue_score: Math.min(100, 50 + recipients.length * 10), risk_level: recipients.length >= 5 ? '高度疑似' : '需关注',
        row_ids: rowsToIdText(group.rows),
      });
    });
    rows = rows.map((row, index) => ({ ...row, index: index + 1 }));
  } else if (config.mode === 'time_relation') {
    const calls = data.call || [];
    const windowMs = Math.max(1, Number(params.windowMinutes || 30)) * 60000;
    bank.filter(row => number(row.amount) >= Number(params.minAmount || 0)).forEach(tx => calls.forEach(call => {
      const txTime = time(tx.transaction_time); const callTime = time(call.call_time);
      if (!txTime || !callTime || Math.abs(txTime - callTime) > windowMs) return;
      rows.push({
        index: 0, transaction_time: tx.transaction_time, account_name: tx.account_name,
        card_number: tx.card_number || tx.account, amount: number(tx.amount),
        opponent: tx.opponent_name || tx.opponent_account, relation_type: '通话', event_time: call.call_time,
        time_diff_minutes: Math.round(Math.abs(txTime - callTime) / 60000), phone: call.phone,
        other_number: call.other_number, other_name: call.opponent_name,
        event_summary: [call.call_type, call.location, call.base_station].map(text).filter(Boolean).join(' / '),
        row_id: tx.id,
      });
    }));
    rows = rows.slice(0, 1000).map((row, index) => ({ ...row, index: index + 1 }));
  } else if (config.mode === 'timeline') {
    rows = bank.filter(row => number(row.amount) >= Number(params.minAmount || 0))
      .sort((a, b) => time(a.transaction_time) - time(b.transaction_time))
      .map((row, index) => ({
        index: index + 1, transaction_time: row.transaction_time, account_name: row.account_name,
        card_number: row.card_number || row.account, amount: number(row.amount),
        flag: row.debit_credit_flag || row.transaction_type,
        opponent: row.opponent_name || row.opponent_account || row.opponent_card_number,
        summary: row.summary || row.remark,
        row_id: row.id,
      }));
  } else if (config.mode === 'coupling') {
    const trips = [];
    (data.hotel || []).forEach(row => trips.push({
      name: text(row.name), at: time(row.check_in_time), detail: text(row.check_in_time) + ' [住宿] ' + text(row.hotel_name)
    }));
    (data.flight_departure || []).forEach(row => trips.push({
      name: text(row.name),
      at: time(row.flight_date || row.departure_time),
      detail: text(row.flight_date) + ' [航班] ' + text(row.departure_airport) + '->' + text(row.arrival_airport)
    }));
    const windowMs = Math.max(0, Number(params.dayWindow || 3)) * 86400000;
    const minAmount = Math.max(0, Number(params.minAmount || 5000));
    bank.forEach(row => trips.forEach(trip => {
      const txTime = time(row.transaction_time);
      if (trip.name && trip.name === text(row.account_name) && number(row.amount) >= minAmount
        && txTime && trip.at && Math.abs(txTime - trip.at) <= windowMs) {
        rows.push({
          beneficiary: row.account_name,
          payer: row.opponent_name,
          amount: number(row.amount),
          transfer_time: row.transaction_time,
          trip: trip.detail,
          diff_days: Math.floor((txTime - trip.at) / 86400000),
          row_id: row.id,
        });
      }
    }));
  } else if (config.mode === 'holiday_travel') {
    const cities = text(params.sensitiveCities || '三亚,丽江,大理,杭州,厦门,桂林,成都,青岛')
      .split(/[,，]/).map(item => item.trim()).filter(Boolean);
    const trips = [];
    (data.flight_departure || []).forEach(row => trips.push({
      passenger_name: row.name, transport_type: '航班', date: text(row.flight_date), number: row.flight_number,
      source: row.departure_airport, target: row.arrival_airport,
    }));
    (data.train || []).forEach(row => trips.push({
      passenger_name: row.name, transport_type: '铁路', date: text(row.departure_time).slice(0, 10), number: row.train_number,
      source: row.departure_station, target: row.arrival_station,
    }));
    rows = trips
      .filter(trip => cities.some(city => text(trip.target).includes(city)))
      .filter(trip => {
        const value = trip.date.slice(5, 10);
        return (value >= '01-01' && value <= '01-03') || (value >= '01-20' && value <= '02-20')
          || (value >= '05-01' && value <= '05-05') || (value >= '10-01' && value <= '10-07');
      })
      .map(trip => ({
        ...trip,
        route: text(trip.source) + ' -> ' + text(trip.target),
        holiday: trip.date.slice(5, 10) >= '10-01' ? '国庆'
          : (trip.date.slice(5, 10) >= '05-01' ? '五一' : (trip.date.slice(5, 10) <= '01-03' ? '元旦' : '春节')),
      }));
  } else if (config.mode === 'relationship') {
    const groups = new Map();
    const touch = name => {
      if (!groups.has(name)) groups.set(name, {
        subject_name: Array.from(selectedNames).join('、') || '所选对象',
        name, call_count: 0, transfer_count: 0, total_flow: 0, source_rows: [],
      });
      return groups.get(name);
    };
    (data.call || []).forEach(row => {
      const name = text(row.opponent_name || row.other_number);
      if (name) touch(name).call_count += 1;
    });
    bank.forEach(row => {
      const name = text(row.opponent_name || row.opponent_account || row.opponent_card_number);
      if (!name) return;
      const group = touch(name); group.transfer_count += 1; group.total_flow += number(row.amount); group.source_rows.push(row);
    });
    const minCalls = Math.max(0, Number(params.minCallCount || 10));
    const minTransfers = Math.max(0, Number(params.minTransferCount || 1));
    rows = Array.from(groups.values())
      .filter(group => group.call_count >= minCalls || group.transfer_count >= minTransfers)
      .map(group => ({
        ...group,
        risk_label: group.call_count >= minCalls && group.transfer_count >= minTransfers
          ? '高频通话+资金往来' : (group.call_count >= minCalls ? '高频通话' : '资金频繁往来'),
        row_ids: rowsToIdText(group.source_rows),
      }));
  }
  rows = rows.slice(0, 100000);
  const incomeExpenseColumns = [
    { key: 'index', label: '序号', format: 'number' },
    { key: 'subject_key', label: '分析对象标识', format: 'text' },
    { key: 'subject_name', label: '对象', format: 'text' },
    { key: 'card_number', label: '卡号/账号', format: 'text' },
    { key: 'category', label: '收支类别', format: 'text' },
    { key: 'year', label: '年份', format: 'text' },
    { key: 'transaction_count', label: '交易笔数', format: 'number' },
    { key: 'income_count', label: '收入笔数', format: 'number' },
    { key: 'income_amount', label: '合计收入', format: 'currency' },
    { key: 'income_ratio', label: '收入占比', format: 'percent' },
    { key: 'expense_count', label: '支出笔数', format: 'number' },
    { key: 'expense_amount', label: '合计支出', format: 'currency' },
    { key: 'expense_ratio', label: '支出占比', format: 'percent' },
    { key: 'total_amount', label: '合计金额', format: 'currency' },
    { key: 'net_amount', label: '净额', format: 'currency' },
  ];
  const baseColumns = config.mode === 'income_expense' ? incomeExpenseColumns : config.columns;
  const technicalColumns = [
    { key: 'row_id', label: '流水ID', format: 'text' },
    { key: 'row_ids', label: '流水ID列表', format: 'text' },
  ].filter(column => !baseColumns.some(item => item.key === column.key));
  const outputColumns = baseColumns.concat(technicalColumns);
  const dataset = sdk.output.createDataset({
    name: 'results', label: '分析结果',
    columns: outputColumns.map(column => ({ key: column.key, label: column.label, type: column.format || 'text' }))
  });
  for (let offset = 0; offset < rows.length; offset += 500) {
    const pageRows = rows.slice(offset, offset + 500).map(row => Object.fromEntries(
      outputColumns.map(column => [column.key, scalar(row[column.key])])
    ));
    if (pageRows.length) sdk.output.appendPage({ datasetId: dataset.datasetId, rows: pageRows });
  }
  sdk.progress.report({ percent: 100, message: '分析完成' });
  return {
    summary: { matchedCount: rows.length },
    datasets: [{ datasetId: dataset.datasetId, name: 'results', label: '分析结果' }]
  };
} };
