const DAY_MS = 24 * 60 * 60 * 1000;
const DISGUISE_KEYWORDS = ['工资', '奖金', '报销', '劳务费', '货款', '备用金', '借款', '还款'];
const COMPANY_SOURCE_KEYWORDS = ['公司经营收入', '经营收入', '项目款', '工程款', '货款', '服务费', '咨询费', '客户付款', '供应商返款', '公户转私', '客户', '项目方', '供应商', '合作方', '公司', '公户'];
const CARRIER_ROLE_KEYWORDS = ['法人', '法定代表人', '实控人', '实际控制人', '财务', '出纳', '股东', '高管', '中间人', '代收', '代付'];
const SUGGESTED_MATERIALS = '公司账簿、利润分配表、股东协议、代持协议、财务凭证、完税记录、聊天记录';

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
const dayNumber = (timeMs) => Math.floor(timeMs / DAY_MS);
const datePart = (value) => text(value).slice(0, 10) || '-';
const getCard = (row) => text(row.card_number || row.account);
const getOpponentAccount = (row) => text(row.opponent_account || row.opponent_card_number);
const getContent = (row) => [row.summary, row.remark, row.transaction_type, row.direction, row.debit_credit_flag]
  .map(text)
  .filter(Boolean)
  .join(' ');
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
const isSelectedSource = (edge, selection) =>
  selection.selectedCards.has(edge.sourceAccount) || selection.selectedNames.has(edge.sourceName);
const isSelectedRecipient = (edge, selection) =>
  selection.selectedCards.has(edge.recipientAccount) || selection.selectedNames.has(edge.recipientName);
const buildEdge = (row) => {
  const direction = row._direction;
  if (direction === 'out') {
    return {
      sourceName: row._accountName,
      sourceAccount: row._card,
      recipientName: row._opponentName,
      recipientAccount: row._opponentAccount,
      transactionTime: row.transaction_time,
      timeMs: row._timeMs,
      day: row._day,
      amount: row._amount,
      summaryText: row._content,
      rowIds: row.id !== undefined && row.id !== null ? [row.id] : []
    };
  }
  if (direction === 'in') {
    return {
      sourceName: row._opponentName,
      sourceAccount: row._opponentAccount,
      recipientName: row._accountName,
      recipientAccount: row._card,
      transactionTime: row.transaction_time,
      timeMs: row._timeMs,
      day: row._day,
      amount: row._amount,
      summaryText: row._content,
      rowIds: row.id !== undefined && row.id !== null ? [row.id] : []
    };
  }
  return null;
};
const mergeDuplicateEdges = (edges) => {
  const byKey = new Map();
  edges.forEach((edge) => {
    const key = [
      text(edge.transactionTime),
      edge.sourceName,
      edge.sourceAccount,
      edge.recipientName,
      edge.recipientAccount,
      finish(edge.amount)
    ].join('|');
    if (!byKey.has(key)) {
      byKey.set(key, { ...edge, rowIds: edge.rowIds.slice(), summaryTexts: [edge.summaryText].filter(Boolean) });
      return;
    }
    const current = byKey.get(key);
    current.rowIds = unique(current.rowIds.concat(edge.rowIds));
    if (edge.summaryText) current.summaryTexts.push(edge.summaryText);
  });
  return Array.from(byKey.values());
};
const amountByRecipient = (edges) => {
  const totals = new Map();
  edges.forEach((edge) => {
    totals.set(edge.recipientName, (totals.get(edge.recipientName) || 0) + edge.amount);
  });
  return totals;
};
const classifyAmountPattern = (values, tolerancePercent) => {
  if (values.length <= 1) return '非规则分配';
  const sorted = values.slice().sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const tolerance = Math.max(0, tolerancePercent) / 100;
  if (max > 0 && (max - min) / max <= tolerance) return '等额分配';
  if (min > 0) {
    const proportional = sorted.every((value) => {
      const ratio = value / min;
      const nearestHalf = Math.round(ratio * 2) / 2;
      const nearestTenth = Math.round(ratio * 10) / 10;
      return Math.abs(ratio - nearestHalf) <= 0.08 || Math.abs(ratio - nearestTenth) <= 0.06;
    });
    if (proportional) return '比例分配';
  }
  return '非规则分配';
};
const findDisguiseKeywords = (edges) => {
  const content = edges.map((edge) => edge.summaryTexts || edge.summaryText || '').join(' ');
  return DISGUISE_KEYWORDS.filter((keyword) => content.includes(keyword));
};
const isCashWithdrawal = (row) =>
  row._direction === 'out' && /取现|取款|现金支取|现金|ATM/i.test(row._content || '');
const confidenceLevel = (score) => {
  if (score >= 80) return '高';
  if (score >= 60) return '中';
  return '低';
};
const riskLevel = (score) => {
  if (score >= 80) return '高度疑似个人账户代发分红';
  if (score >= 60) return '重点核查';
  if (score >= 40) return '一般关注';
  return '留痕观察';
};
const splitTokens = (value) => unique(String(value ?? '')
  .split(/[、,，;；\n\r\t ]+/)
  .map((item) => item.trim()));
const includesToken = (value, tokens) => {
  const valueText = text(value);
  return valueText && tokens.some((token) => valueText === token || valueText.includes(token) || token.includes(valueText));
};
const edgeMatchesTokens = (edge, tokens, side = 'any') => {
  if (!tokens.length) return false;
  const sourceMatched = includesToken(edge.sourceName, tokens) || includesToken(edge.sourceAccount, tokens);
  const recipientMatched = includesToken(edge.recipientName, tokens) || includesToken(edge.recipientAccount, tokens);
  if (side === 'source') return sourceMatched;
  if (side === 'recipient') return recipientMatched;
  return sourceMatched || recipientMatched;
};
const contentMatches = (value, tokens) => {
  const source = text(value);
  return source && tokens.some((token) => source.includes(token));
};
const classifyCarrierRole = (name, tokens) => {
  const nameText = text(name);
  const role = CARRIER_ROLE_KEYWORDS.find((keyword) => nameText.includes(keyword));
  if (role) return role;
  if (includesToken(nameText, tokens)) return '公司资金承载人';
  return '疑似个人承载账户';
};
const sourceEdgeLooksLikeCompanyInterest = (edge, sourceTokens) =>
  edgeMatchesTokens(edge, sourceTokens, 'source')
  || contentMatches(edge.sourceName, COMPANY_SOURCE_KEYWORDS)
  || contentMatches(edge.summaryText, COMPANY_SOURCE_KEYWORDS);
const summarizeFundSources = (sources, sourceTokens) => {
  if (!sources.length) return { relatedCompany: '-', fundSource: '-' };
  const companySources = sources.filter((edge) => sourceEdgeLooksLikeCompanyInterest(edge, sourceTokens));
  const selected = companySources.length ? companySources : sources;
  const relatedCompany = unique(selected.map((edge) => edge.sourceName)).join('、') || '-';
  const fundSource = selected
    .slice(0, 3)
    .map((edge) => `${edge.sourceName || '未知来源'} ${finish(edge.amount)} ${text(edge.summaryText) || ''}`.trim())
    .join('；') || '-';
  return { relatedCompany, fundSource };
};
const ratioText = (edges) => {
  const totals = amountByRecipient(edges);
  const total = Array.from(totals.values()).reduce((sum, value) => sum + value, 0);
  if (total <= 0) return '-';
  return Array.from(totals.entries())
    .map(([name, value]) => `${name}:${finish(value / total * 100, 1)}%`)
    .join('、');
};
const roleAnchorMatched = (roleMode, sourceSelected, selectedRecipientCount) => {
  if (roleMode === 'payer') return sourceSelected;
  if (roleMode === 'receiver') return selectedRecipientCount > 0;
  return sourceSelected || selectedRecipientCount > 0;
};

const DATA_FIELDS = ["id","account_name","account","card_number","id_card","phone","debit_credit_flag","transaction_type","transaction_time","transaction_timestamp","amount","balance","opponent_name","opponent_card_number","opponent_account","opponent_id_card","opponent_bank","summary","remark","sub_serial_number","trading_outlet","subject_code","teller_code","subject_name","branch_name","sub_account","serial_number","merchant","bank_name","ip_address","mac_address","device_info","currency","open_date","open_org_code","open_org_name","account_status","machine_time","transaction_code","ticket_number","channel","service_interface","terminal_number","event_number"];
const OUTPUT_KEYS = ["index","clueType","relatedCompany","fundSource","fundCarrier","fundCarrierRole","batchType","sourceNames","sourceAccountCount","batchDateRange","distributionTime","recipientNames","distributionObjects","recipientCount","selectedRecipientNames","selectedRecipientCount","transactionCount","totalAmount","distributionAmount","maxRecipientAmount","minRecipientAmount","amountPattern","suspectedDistributionRatio","historicalBatchCount","disguiseKeywords","cashClueCount","cashClueAmount","fundPath","hitRules","confidenceLevel","clueScore","riskScore","riskLevel","suggestedMaterials","rowIds","clue_type","fund_carrier","source_names","batch_date_range","recipient_names","recipient_count","total_amount","fund_path","clue_score","risk_score","risk_level","row_ids"];
const NUMBER_KEYS = new Set(["index","sourceAccountCount","recipientCount","selectedRecipientCount","transactionCount","totalAmount","distributionAmount","maxRecipientAmount","minRecipientAmount","historicalBatchCount","cashClueCount","cashClueAmount","clueScore","riskScore","recipient_count","total_amount","clue_score","risk_score"]);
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
    label: "股东分红线索",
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
      fund_carrier: row.fundCarrier,
      source_names: row.sourceNames,
      batch_date_range: row.batchDateRange,
      recipient_names: row.recipientNames,
      recipient_count: row.recipientCount,
      total_amount: row.totalAmount,
      fund_path: row.fundPath,
      clue_score: row.clueScore,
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
    datasets: [{ datasetId: dataset.datasetId, name: 'results', label: "股东分红线索" }]
  };
};

module.exports = { run(input) {
  const params = {
    ...(input.params || {}),
    cardNumbers: input.selection?.bankCards || [],
    subjects: (input.selection?.subjects || []).map(subject => ({ ...subject, bankCards: [] }))
  };
  const selection = buildSelection(params);
  const carrierTokens = splitTokens(params.companyFundCarrierGroup || params.company_fund_carrier_group);
  const sourceTokens = splitTokens(params.companyInterestSourceGroup || params.company_interest_source_group);
  const recipientTokens = splitTokens(params.dividendRecipientGroup || params.dividend_recipient_group);
    const roleMode = text(params.roleMode || 'auto');
    const windowDays = Math.max(0, Number(params.batchWindowDays ?? 3));
    const maxSpanDays = Math.max(0, windowDays * 2);
    const minRecipients = Math.max(2, Number(params.minRecipients || 3));
    const minAmount = Math.max(0, Number(params.minAmount || 0));
    const amountTolerancePercent = Math.max(0, Number(params.amountTolerancePercent ?? 10));
    const sourceLookbackDays = Math.max(1, Number(params.sourceLookbackDays ?? 30));
    const sourceMinAmount = Math.max(0, Number(params.sourceMinAmount ?? Math.max(minAmount, 50000)));
    const maxRows = Math.max(1000, Math.min(500000, Number(params.maxRows || 300000)));
  const sourceRows = readBankRows(params, maxRows);
    const normalizedRows = sourceRows
      .map((row) => ({
        ...row,
        _timeMs: toMs(row.transaction_time),
        _amount: amount(row.amount),
        _direction: getDirection(row),
        _day: dayNumber(toMs(row.transaction_time)),
        _card: getCard(row),
        _accountName: text(row.account_name),
        _opponentName: text(row.opponent_name),
        _opponentAccount: getOpponentAccount(row),
        _content: getContent(row)
      }))
      .filter((row) => row._timeMs > 0 && row._amount >= minAmount && row._direction);

    const edges = mergeDuplicateEdges(normalizedRows
      .map(buildEdge)
      .filter((edge) => edge && edge.sourceName && edge.recipientName && edge.sourceName !== edge.recipientName));

    const cashRows = normalizedRows.filter(isCashWithdrawal);
    const bySource = new Map();
    edges.forEach((edge) => {
      if (!bySource.has(edge.sourceName)) bySource.set(edge.sourceName, []);
      bySource.get(edge.sourceName).push(edge);
    });

    const candidateClusters = [];
    bySource.forEach((sourceEdges, sourceName) => {
      const sorted = sourceEdges.slice().sort((a, b) => a.day - b.day || a.timeMs - b.timeMs);
      let current = null;
      const closeCluster = () => {
        if (!current) return;
        const recipients = unique(current.edges.map((edge) => edge.recipientName));
        if (recipients.length >= minRecipients) candidateClusters.push({ sourceName, ...current, recipients });
        current = null;
      };

      sorted.forEach((edge) => {
        if (!current) {
          current = { startDay: edge.day, endDay: edge.day, edges: [edge] };
          return;
        }
        const gap = edge.day - current.endDay;
        const span = edge.day - current.startDay;
        if (gap <= windowDays && span <= maxSpanDays) {
          current.edges.push(edge);
          current.endDay = Math.max(current.endDay, edge.day);
        } else {
          closeCluster();
          current = { startDay: edge.day, endDay: edge.day, edges: [edge] };
        }
      });
      closeCluster();
    });

    const clusterCountBySource = new Map();
    candidateClusters.forEach((cluster) => {
      clusterCountBySource.set(cluster.sourceName, (clusterCountBySource.get(cluster.sourceName) || 0) + 1);
    });

    const outputRows = [];
    candidateClusters.forEach((cluster) => {
      const sourceSelected = cluster.edges.some((edge) => isSelectedSource(edge, selection));
      const selectedRecipients = unique(cluster.edges
        .filter((edge) => isSelectedRecipient(edge, selection))
        .map((edge) => edge.recipientName));
      const carrierMatched = sourceSelected
        || edgeMatchesTokens(cluster.edges[0], carrierTokens, 'source')
        || CARRIER_ROLE_KEYWORDS.some((keyword) => text(cluster.sourceName).includes(keyword));
      const groupRecipients = unique(cluster.edges
        .filter((edge) => edgeMatchesTokens(edge, recipientTokens, 'recipient'))
        .map((edge) => edge.recipientName));
      const matchedRecipients = unique(selectedRecipients.concat(groupRecipients));
      if (!roleAnchorMatched(roleMode, carrierMatched, matchedRecipients.length)) return;

      const amounts = Array.from(amountByRecipient(cluster.edges).values());
      const amountPattern = classifyAmountPattern(amounts, amountTolerancePercent);
      const totalAmount = amounts.reduce((sum, value) => sum + value, 0);
      const sourceAccounts = unique(cluster.edges.map((edge) => edge.sourceAccount));
      const disguiseKeywords = findDisguiseKeywords(cluster.edges);
      const firstEdgeTimeMs = Math.min(...cluster.edges.map((edge) => edge.timeMs));
      const priorSources = edges.filter((edge) =>
        edge.recipientName === cluster.sourceName
        && edge.timeMs < firstEdgeTimeMs
        && edge.timeMs >= firstEdgeTimeMs - sourceLookbackDays * DAY_MS
        && edge.amount >= sourceMinAmount);
      const companyInterestSources = priorSources.filter((edge) => sourceEdgeLooksLikeCompanyInterest(edge, sourceTokens));
      const sourceEvidence = companyInterestSources.length ? companyInterestSources : priorSources;
      const sourceSummary = summarizeFundSources(sourceEvidence, sourceTokens);
      const cashClues = cashRows.filter((row) =>
        row._accountName === cluster.sourceName
        && row._day >= cluster.startDay - windowDays
        && row._day <= cluster.endDay + windowDays);
      const cashAmount = cashClues.reduce((sum, row) => sum + row._amount, 0);
      const historicalBatchCount = clusterCountBySource.get(cluster.sourceName) || 1;
      const hitRules = [];
      let score = 0;
      if (carrierMatched) {
        score += 20;
        hitRules.push('付款人为法人、实控人、财务、出纳、股东或中间人等资金承载人');
      }
      if (sourceEvidence.length > 0) {
        score += 20;
        hitRules.push(`付款前${sourceLookbackDays}天内收到公司、公户、客户、项目方或供应商等大额资金`);
      }
      if (matchedRecipients.length > 0) {
        score += 20;
        hitRules.push('收款人为股东、隐名股东、干部本人、亲属或特定关系人');
      }
      if (cluster.recipients.length >= minRecipients) {
        score += 10;
        hitRules.push('同期向多人分散转账');
      }
      if (amountPattern !== '非规则分配') {
        score += 15;
        hitRules.push('金额与股权比例、出资比例或约定比例特征接近');
      }
      if (disguiseKeywords.length > 0) {
        score += 5;
        hitRules.push(`摘要使用模糊名义：${disguiseKeywords.join('、')}`);
      }
      if (historicalBatchCount >= 2) {
        score += 10;
        hitRules.push('多个周期重复出现类似分配');
      }
      score = Math.min(100, Math.round(score));
      const ratio = ratioText(cluster.edges);
      const carrierRole = classifyCarrierRole(cluster.sourceName, carrierTokens);
      const fundPath = `${sourceSummary.relatedCompany !== '-' ? sourceSummary.relatedCompany : '公司/客户/项目方/供应商'} -> ${cluster.sourceName} -> ${cluster.recipients.join('、')}`;

      outputRows.push({
        clueType: '疑似股东分红 / 疑似个人账户代发分红',
        relatedCompany: sourceSummary.relatedCompany,
        fundSource: sourceSummary.fundSource,
        fundCarrier: cluster.sourceName,
        fundCarrierRole: carrierRole,
        batchType: carrierMatched ? '资金承载人发放批次' : '接收人锚点批次',
        sourceNames: cluster.sourceName,
        sourceAccountCount: sourceAccounts.length,
        batchDateRange: `${datePart(cluster.edges[0].transactionTime)} 至 ${datePart(cluster.edges[cluster.edges.length - 1].transactionTime)}`,
        distributionTime: `${datePart(cluster.edges[0].transactionTime)} 至 ${datePart(cluster.edges[cluster.edges.length - 1].transactionTime)}`,
        recipientNames: cluster.recipients.join('、'),
        distributionObjects: cluster.recipients.join('、'),
        recipientCount: cluster.recipients.length,
        selectedRecipientNames: matchedRecipients.join('、') || '-',
        selectedRecipientCount: matchedRecipients.length,
        transactionCount: cluster.edges.length,
        totalAmount: finish(totalAmount),
        distributionAmount: finish(totalAmount),
        maxRecipientAmount: finish(Math.max(...amounts)),
        minRecipientAmount: finish(Math.min(...amounts)),
        amountPattern,
        suspectedDistributionRatio: ratio,
        historicalBatchCount,
        disguiseKeywords: disguiseKeywords.join('、') || '-',
        cashClueCount: cashClues.length,
        cashClueAmount: finish(cashAmount),
        fundPath,
        hitRules: hitRules.join('、'),
        confidenceLevel: confidenceLevel(score),
        clueScore: score,
        riskScore: score,
        riskLevel: riskLevel(score),
        suggestedMaterials: SUGGESTED_MATERIALS,
        rowIds: unique(cluster.edges.flatMap((edge) => edge.rowIds))
      });
    });

    const output = outputRows
      .sort((a, b) => b.clueScore - a.clueScore || b.recipientCount - a.recipientCount || b.totalAmount - a.totalAmount)
      .slice(0, 1000)
      .map((row, index) => ({ index: index + 1, ...row }));
  return writeResults(output, sourceRows.length);
} };
