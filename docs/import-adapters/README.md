# 银行流水 JSON 适配包规范

适配包只能是 JSON，系统不会执行其中的脚本、任意表达式或外部命令。外部协议支持 v1/v2 共存，内部统一编译为工作簿解释计划并共用验证、Registry、字段映射和导入链路。

- v1 JSON Schema：[import-adapter-v1.schema.json](./import-adapter-v1.schema.json)
- v1 可直接验证示例：[psbc-mixed-statement.user.json](./examples/psbc-mixed-statement.user.json)
- v2 JSON Schema：[import-adapter-v2.schema.json](./import-adapter-v2.schema.json)
- v2 多数据集示例：[boc-multi-sheet.user.json](./examples/boc-multi-sheet.user.json)

## 1. 职责边界

适配器、模板和导入引擎分别承担不同职责：

| 层 | 负责 | 不负责 |
| --- | --- | --- |
| 结构适配器 | 找 Sheet、找表头、提取标签值上下文、过滤空行/重复表头/页脚、补全所有可精确取得的系统字段 | 修改案件库、执行脚本、推断案件事实 |
| 字段模板 | 将原始表头或上下文标签映射为标准字段 key | 行筛选和数据库写入 |
| 导入引擎 | 清洗日期/金额、校验必填字段、去重、真实事务试导和正式入库 | 猜测未知表格结构 |

最终进入系统的是一张扁平标准表：每行一条流水，开户和账户上下文补到每条交易记录。

## 2. 安全与安装门槛

系统对 JSON 使用严格白名单校验：任何未知属性、未知版本、非法字段 key 或脚本属性都会被拒绝。适配包文件不能超过 1MB，样本只能是 XLSX、XLS 或 CSV，不能超过 50MB，单 Sheet 不能超过 20000 行。

安装顺序固定为：

1. 校验 JSON Schema、版本、适配器 ID 和标准字段。
2. 使用样本执行 detect 和 normalize。
3. 执行字段映射、清洗和必填校验。
4. 在当前案件库事务中调用真实 `BatchIngestor` 试导。
5. 检查候选行是否全部导入或判重，并强制回滚事务。
6. 全部通过后才保存字段模板、适配包文件和运行时注册信息。

任何一步失败都不会保存模板，也不会让适配器进入自动匹配。v1 每个适配包必须且只能携带一个字段模板，确保该模板就是当前样本实际试导通过的模板。系统内置适配器不能删除；同 ID 用户适配器升级前需要先删除旧版本。

## 3. 顶层结构

```json
{
  "schemaVersion": "import-adapter/v1",
  "packageVersion": "1.0.0",
  "id": "bank_name_statement",
  "name": "某银行流水适配器",
  "dataType": "bank",
  "fileTypes": ["xlsx", "xls", "csv"],
  "derivedFrom": {
    "adapterId": "source_bank_statement",
    "packageVersion": "1.0.0"
  },
  "targetApp": {
    "minVersion": "0.0.0",
    "maxTestedVersion": "0.0.0"
  },
  "adapter": {},
  "templates": []
}
```

`id` 必须以小写字母开头，只能包含小写字母、数字和下划线。`packageVersion`、`minVersion`、`maxTestedVersion` 使用 `主版本.次版本.修订版本`。当前只支持 `dataType: "bank"`。`derivedFrom` 仅用于追溯派生关系；派生包必须仍然是自包含 JSON，不能依赖来源包在本机继续存在。

## 4. 识别规则

`adapter.detect.header` 在每个 Sheet 的前 `scanRows` 行中查找表头：

```json
{
  "header": {
    "scanRows": 50,
    "expectedHeaders": ["交易时间", "交易金额", "账户余额"],
    "requiredHeaders": ["交易时间", "交易金额"],
    "minMatches": 3
  },
  "titleHints": ["交易明细列表"],
  "contextHints": ["账号/卡号", "户名"],
  "confidence": { "withContext": 90, "withoutContext": 72 },
  "reason": "识别到某银行交易明细结构"
}
```

- 表头比较会忽略大小写、空白和常见中英文标点。
- `requiredHeaders` 必须同时出现在 `expectedHeaders` 中。
- `minMatches` 不能超过 `expectedHeaders` 数量。
- 命中标题或上下文提示时使用 `withContext`，否则使用 `withoutContext`。
- 多个适配器同时命中时，已通过样本验证的用户适配包优先于官方适配包；同一来源内再采用置信度最高者。规则应包含足够特征，避免只凭“日期、金额”这种通用表头给出高分。

## 5. 归一化规则

`adapter.normalize.header` 与识别规则结构相同，用于再次确定实际表头。通常应与 `detect.header` 保持一致。

### 5.1 上下文行

```json
{
  "contextRows": {
    "includeRowsBeforeHeader": true,
    "includeContextRowsAfterHeader": true
  }
}
```

- 未填写或设置为 `false` 时，不收集对应区域。
- 表头前的 `标签, 值, 标签, 值` 行会保留为上下文。
- 表头后的行只有在非空单元格不超过 8 个且至少识别出两个账户上下文字段时，才视为上下文。
- 系统会将账号、卡号、户名、证件号码、银行名称、开户机构名称规范化，同时保留原始标签，供模板映射其他标准字段。

### 5.2 交易行

```json
{
  "dataRows": {
    "skipBlankRows": true,
    "skipRepeatedHeader": true,
    "skipContextRows": true,
    "stopAtFirstBlankAfterData": false,
    "footerStartHints": ["制表人", "机构名称", "打印日期"]
  }
}
```

前三个 `skip*` 选项默认是 `true`，`stopAtFirstBlankAfterData` 默认是 `false`。命中任一 `footerStartHints` 后停止读取当前 Sheet。

## 6. 字段模板

`templates[].mappings` 的方向是“原始表头或上下文标签 -> 系统标准字段 key”，不能反写：

```json
{
  "id": "bank_name_template",
  "name": "某银行流水模板",
  "mappings": {
    "户名": "account_name",
    "账号/卡号": "account",
    "卡号": "card_number",
    "交易时间": "transaction_time",
    "交易时间戳": "transaction_timestamp",
    "交易金额": "amount",
    "账户余额": "balance"
  }
}
```

银行流水核心必填字段通常是 `account_name`、`account`、`card_number`、`transaction_time`、`amount`，实际要求以系统设置中的数据类型配置为准。`transaction_timestamp` 是独立字段；当标准交易时间缺失时，导入引擎可从可解析的时间戳派生 `transaction_time`，但不会覆盖原时间戳。

同一标准字段允许由多个原始标签映射，系统按模板顺序选择首个非空值。金额使用正负号时只需映射到 `amount`：导入引擎会由符号派生 `debit_credit_flag`，并将金额按绝对值保存。

### 6.1 固定默认值

确实跨文件不变的固定值可以写入 `defaults`，键必须是系统标准字段 key：

```json
{
  "defaults": {
    "currency": "人民币元"
  }
}
```

上下文标签提取到的值优先于 `defaults`。从开户信息 Sheet、当前案件或当前导入文件补全出的户名、账号、卡号、证件号码不能写入 `defaults`，因为它们不是可复用的结构规则。导入页“另存适配方案”只保存用户显式添加的固定列和原方案默认值。

### 组合列拆分

当一个原始列同时包含两个系统字段时，可在模板中声明 `columnSplits`。拆分直接产生两个标准字段，不需要把虚拟结果写入表头检测规则：

```json
{
  "columnSplits": [{
    "sourceHeader": "对方账号及名称",
    "mode": "digits",
    "firstTargetField": "opponent_account",
    "secondTargetField": "opponent_name"
  }]
}
```

`mode` 支持：`digits`（提取第一段连续数字）、`chinese_boundary`（从首个汉字处分开）、`delimiter`（需提供 `delimiter`）和 `fixed_length`（需提供 `length`，`fixedSide` 为 `left` 或 `right`）。每个源列最多配置一条二分规则；两个结果必须映射到不同的系统字段。旧适配包未声明 `columnSplits` 时行为保持不变。

若银行使用 `0/1`、`1/2` 等专用借贷编码，可在模板中声明原始值到进出方向的手动映射：

```json
{
  "debitCreditMappings": {
    "0": "inflow",
    "1": "outflow"
  }
}
```

手动映射只覆盖已声明的原始值；未声明的值继续使用系统现有的借/贷、D/C 和金额符号自动判断。映射值仅允许 `inflow`（进账）或 `outflow`（出账）。

## 7. 用户与 AI 编写流程

手写流程：

1. 复制示例并更改 `id`、名称和版本。
2. 从异常文件中记录真实表头、标题提示、上下文标签和页脚提示，不写入任何真实姓名、账号或金额。
3. 填写 detect/normalize 和字段模板。
4. 在“系统设置 -> 导入适配器”中选择 JSON 与原始异常样本并验证。
5. 核对命中 Sheet、候选行数、标准字段预览、补全值、重复数和跳过原因。
6. 只有界面显示“验证通过，可安装”时安装。

AI 辅助流程：在安装对话框选择异常样本，点击“复制脱敏 AI 提示词”。系统只复制前 20 行、前 30 列的结构摘要；姓名、账号、证件、手机号、日期、金额和自由文本均替换为占位符，不会把原文件上传给 AI。将 AI 返回的纯 JSON 保存为适配包后，仍必须执行上述本地验证。

导入页另存流程：银行流水完成列映射后点击“另存适配方案”。若当前文件已命中声明式适配器，系统会复制其结构规则、保留上下文标签映射，并以当前映射生成新的用户包；否则仅能生成严格的平面表适配包。两种方式都要通过真实入库回滚验证后才会出现于方案中心。

## 8. v2 工作簿解释计划

当字段分散在多个 Sheet，或一个交易 Sheet需要通过账号、卡号、子账号等关系获取补全值时，使用 `import-adapter/v2`。补全范围不应只覆盖必填字段；证件号码、联系电话、开户日期、开户机构、账户状态等系统已定义字段，只要来源明确并能精确关联，也应写入每条交易记录。v2 不预设银行固定 Sheet 类型，而是由包声明：

- `workbook.datasets`：任意命名的交易或辅助数据集，以及各自的表头识别、提取布局和规范字段。
- `workbook.relations`：数据集之间的精确字段连接，当前只允许 `many_to_one`。
- `workbook.enrichments`：标准字段的有序来源及显式关系路径。
- `workbook.transactionDataset`：最终输出流水的数据集；设置 `allowMultiple: true` 时可合并多个命中交易 Sheet。

数据集名称由适配包决定。`accounts`、`subaccounts` 只是示例，系统不会按这些名称执行银行专用逻辑。Sheet 名称也只能放在 `sheetNameHints` 中增加置信度，必须同时用真实表头识别。

文档中的中国银行包只是多 Sheet 验收样本，不是执行规则。其他银行可以使用任意数据集 ID、任意 Sheet 名和任意数量的辅助层级；执行器只依据包内 `role`、表头规则、关系路径和系统当前字段配置工作。

### 8.1 数据集字段

v2 的 `datasets[].fields` 方向是“数据集规范字段 -> 原始表头别名数组”：

```json
{
  "fields": {
    "transaction_account": ["交易账号", "账号"],
    "card_number": ["交易卡号", "银行卡号"]
  }
}
```

`extract.kind` 当前支持：

- `table`：一行表头、后续每行一条记录。
- `key_value`：在 Sheet 中按标签查找相邻非空值，生成一条辅助记录。

### 8.2 精确关系

关系只允许白名单标准化器：`text`、`account_number`、`card_number`、`id_card`。连接采用标准化后的精确相等，不允许用姓名或摘要进行模糊身份关联。

```json
{
  "id": "transaction_to_account",
  "from": { "dataset": "transactions", "field": "account" },
  "to": { "dataset": "account_lookup", "field": "account" },
  "normalizer": "account_number",
  "cardinality": "many_to_one"
}
```

一个连接键命中多个辅助记录时，验证和导入都会失败，不会选择第一条。

### 8.3 字段补全和证据

每个 enrichment 可声明多个有序来源。直接值未通过 `non_empty/account_number/card_number/id_card/phone` 校验时才尝试后续关系来源；多个有效来源给出不同值时视为冲突。

作者应以系统当前标准字段表为目标进行“应补尽补”：遍历所有有用数据集，凡是语义明确、关系唯一且系统存在对应字段的内容，都加入 `fields`、`enrichments` 和 `templates.mappings`。只有系统必填字段设置 `required: true`；仅提供电话等可选补全值的数据集设置 `required: false`。可选字段或可选数据集不存在、值未通过校验时保持为空，不应阻断整个文件导入。系统没有对应字段、只能模糊猜测或存在多个候选的内容不得强行补入。

安装验证会检查从交易数据集可达的数据集字段。若某个字段名称本身就是系统标准字段，但未被交易模板映射、enrichment 或 defaults 覆盖，报告会给出“可达标准字段尚未映射或补全”警告；该警告用于发现漏列，不会把可选字段升级为安装阻断项。

成功解析的字段会记录交易行号、来源数据集、来源 Sheet、来源行、来源字段和关系链，并在安装验证界面展示。案件中的真实户名、账号和卡号仍不能写入 `defaults`。

v2 模板的 `mappings` 方向是“交易数据集字段或 enrichment 目标字段 -> 系统标准字段 key”。这与 v1 的“原始表头 -> 标准字段 key”不同。

### 8.4 版本选择

- 单 Sheet 平面表、表头前后上下文：继续使用 v1。
- 多 Sheet 精确关联、键值辅助表、多交易 Sheet 合并，以及跨 Sheet 可选字段补全：使用 v2。
- 系统保留 v1 兼容编译器，不要求重写已安装包。
- 脱敏 AI 提示词根据样本 Sheet 数默认选择版本；最终仍必须经过本地样本 dry-run。

当前整本工作簿执行受样本安全限制：文件不超过 50MB，单 Sheet 不超过 20000 行。超出限制或需要重复分段、透视转明细、动态拆合列时，应先扩展受控原语。

## 9. v1 能力边界

当前 v1 可以处理：

- 表头不在首行，标题或说明位于表头前。
- 同一 Sheet 内的标签值账户上下文。
- 空行、重复表头、账户上下文行和固定页脚过滤。
- 多 Sheet 文件中选择最匹配的单个交易 Sheet。
- 字段别名差异、正负金额借贷方向、系统已支持的日期金额清洗。

当前 v1 不能仅靠 JSON 处理：

- 账户信息与交易明细分居不同 Sheet 且必须跨 Sheet 连接。
- 同一 Sheet 中多账户分段且每段上下文必须分别附着到后续流水。
- 合并多个交易 Sheet、透视表转明细、动态拆列/合列。
- PDF、图片、OCR、加密文件或损坏文件。
- 任意自定义函数、正则替换脚本、数据库或网络访问。

遇到这些边界时不要用高置信度规则勉强适配；应提交脱敏结构样本，先扩展下一版声明式 DSL，再由同一安全校验和 dry-run 链路验收。

## 10. 常见失败

| 提示 | 处理 |
| --- | --- |
| `适配包结构校验失败` | 对照 JSON Schema 删除未知字段，检查版本、ID 和数据类型。 |
| `样本文件未命中 detect 规则` | 核对真实表头，降低过高的 `minMatches`，但不要移除关键必需表头。 |
| `未能提取交易明细行` | 检查表头位置、首个空行停止和页脚提示是否过早命中。 |
| `Missing required field` | 补充字段映射或上下文标签映射；不能虚构必填值。 |
| `包含未知标准字段` | 使用当前系统设置中存在的字段 key。 |
| `已经安装` | 删除旧 ID 后再安装新版本，或为并行适配器使用新 ID。 |
| `候选流水仅部分通过` | 修正日期、金额、上下文或必填字段；部分成功不会通过安装。 |
| `未识别到必需数据集` | 检查 v2 数据集表头特征和样本 Sheet，Sheet 名提示不能替代表头规则。 |
| `关系 ... 找到多个候选` | 增加可唯一定位的关系数据集或连接键，不能依赖候选顺序。 |
| `字段 ... 存在多个冲突值` | 核对直接值和关系来源；冲突来源不会按优先级静默覆盖。 |

`schemaVersion` 发生变化表示 DSL 不兼容升级；`packageVersion` 用于同一适配器自身版本管理。旧包升级前应保留原 JSON 和验证样本，以便回退和重新验收。
