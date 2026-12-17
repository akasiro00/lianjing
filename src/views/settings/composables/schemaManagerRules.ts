export const createRules = {
  name: [
    { required: true, message: '请输入类型 Key（英文）', trigger: 'blur' },
    { pattern: /^[a-z][a-z0-9_]*$/, message: '格式不正确', trigger: 'blur' },
  ],
  display_name: [
    { required: true, message: '请输入显示名', trigger: 'blur' },
  ],
}

export const fieldRules = {
  key: [
    { required: true, message: '请输入字段 Key（英文）', trigger: 'blur' },
    { pattern: /^[a-z][a-z0-9_]*$/, message: '格式不正确', trigger: 'blur' },
  ],
  label: [
    { required: true, message: '请输入字段标签', trigger: 'blur' },
  ],
  type: [
    { required: true, message: '请选择类型', trigger: 'change' },
  ],
}

const fieldTypeLabels: Record<string, string> = {
  string: '文本',
  integer: '整数',
  float: '浮点',
  datetime: '日期',
  boolean: '布尔',
  json: 'JSON',
}

export const fieldTypeLabel = (type: string) => fieldTypeLabels[type] || type
