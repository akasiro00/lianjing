export type CaseEditorForm = {
  id: string | number
  caseNumber: string
  caseName: string
  caseCategory: string
  createTime: string
  casePassword: string
  caseDescription: string
}

const toDateInputValue = (value: unknown) => {
  if (!value) return ''

  const date = new Date(String(value))
  if (Number.isNaN(date.getTime())) return String(value)

  return date.toISOString().split('T')[0]
}

export const createNewCaseForm = (): CaseEditorForm => ({
  id: '',
  caseNumber: '自动生成',
  caseName: '',
  caseCategory: '',
  createTime: new Date().toISOString().split('T')[0],
  casePassword: '',
  caseDescription: ''
})

export const createEditCaseForm = (caseData: any): CaseEditorForm => ({
  id: caseData?.id || '',
  caseNumber: caseData?.case_number || '',
  caseName: caseData?.case_name || '',
  caseCategory: caseData?.case_status || '',
  createTime: toDateInputValue(caseData?.case_start_time),
  casePassword: '',
  caseDescription: caseData?.description || ''
})

export const toCreateCasePayload = (form: CaseEditorForm) => ({
  case_name: form.caseName,
  case_status: form.caseCategory,
  case_start_time: form.createTime,
  password: form.casePassword,
  description: form.caseDescription
})

export const toUpdateCasePayload = (form: CaseEditorForm) => ({
  id: form.id,
  case_name: form.caseName,
  case_status: form.caseCategory,
  case_start_time: form.createTime,
  description: form.caseDescription
})
