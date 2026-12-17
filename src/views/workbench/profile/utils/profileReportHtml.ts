type ProfileRecord = Record<string, any>

export function getProfileReportFileName(profile: ProfileRecord) {
  return `${profile.name || '人物'}_研判报告.pdf`
}

export function buildProfileReportHtml(profile: ProfileRecord, generatedAt = new Date()) {
  const phones = toStringList(profile.phones)
  const accounts = toStringList(profile.accounts)
  const vehicles = toStringList(profile.vehicles)
  const properties = toStringList(profile.properties)

  return `
<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body {
      font-family: "SimSun", "Songti SC", serif;
      padding: 40px;
      color: #1f2937;
      line-height: 1.6;
    }
    h1 {
      text-align: center;
      border-bottom: 2px solid #d1d5db;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .meta {
      text-align: right;
      font-size: 12px;
      color: #6b7280;
      margin-bottom: 20px;
    }
    .section { margin-bottom: 30px; }
    .section-title {
      font-weight: bold;
      font-size: 16px;
      background: #f3f4f6;
      padding: 8px 10px;
      margin-bottom: 15px;
      border-left: 4px solid #409eff;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 15px 30px;
    }
    .info-item {
      display: flex;
      font-size: 13px;
    }
    .label {
      color: #6b7280;
      width: 80px;
      flex-shrink: 0;
    }
    .value {
      color: #111827;
      font-weight: 500;
      word-break: break-all;
    }
    .mono {
      font-family: Consolas, Monaco, monospace;
      letter-spacing: 0.5px;
    }
    .tag-container {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .tag {
      border: 1px solid #d1d5db;
      padding: 2px 6px;
      font-size: 12px;
      border-radius: 2px;
    }
  </style>
</head>
<body>
  <h1>人物研判报告</h1>
  <div class="meta">生成时间: ${escapeHtml(generatedAt.toLocaleString())}</div>

  <div class="section">
    <div class="section-title">基础档案</div>
    <div class="info-grid">
      ${renderInfoItem('姓名:', profile.name || '未知')}
      ${renderInfoItem('身份证:', profile.id_card || '-', 'mono')}
      ${renderInfoItem('类型:', profile.entity_type === 'person' ? '个人' : '单位')}
      ${renderInfoItem('性别:', profile.gender || '-')}
      ${renderInfoItem('出生日期:', profile.birth_date || '-')}
      ${renderInfoItem('籍贯:', profile.province || '-')}
    </div>
  </div>

  <div class="section">
    <div class="section-title">联系信息</div>
    ${renderTagList(phones, '无记录')}
  </div>

  <div class="section">
    <div class="section-title">资金账号</div>
    ${renderTagList(accounts, '无记录')}
  </div>

  <div class="section">
    <div class="section-title">关联财产</div>
    <p><strong>房产:</strong> ${renderInlineList(properties)}</p>
    <p><strong>车辆:</strong> ${renderInlineList(vehicles)}</p>
  </div>
</body>
</html>
`
}

function renderInfoItem(label: string, value: unknown, className = '') {
  const valueClass = className ? `value ${className}` : 'value'
  return `
    <div class="info-item">
      <span class="label">${escapeHtml(label)}</span>
      <span class="${valueClass}">${escapeHtml(String(value))}</span>
    </div>
  `
}

function renderTagList(values: string[], emptyText: string) {
  if (values.length === 0) return escapeHtml(emptyText)

  return `
    <div class="tag-container">
      ${values.map(value => `<span class="tag">${escapeHtml(value)}</span>`).join('')}
    </div>
  `
}

function renderInlineList(values: string[]) {
  return values.length > 0 ? values.map(escapeHtml).join(', ') : '无记录'
}

function toStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(item => String(item || '').trim()).filter(Boolean)
  }

  if (typeof value !== 'string') return []

  const trimmed = value.trim()
  if (!trimmed) return []

  try {
    const parsed = JSON.parse(trimmed)
    if (Array.isArray(parsed)) {
      return parsed.map(item => String(item || '').trim()).filter(Boolean)
    }
  } catch {
    // Plain string values are accepted below.
  }

  return [trimmed]
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
