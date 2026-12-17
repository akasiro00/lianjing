import { ElMessage, ElMessageBox } from 'element-plus'
import { escapeHtml } from './virtualDataTableUtils'

export const showVirtualTableSourceFileInfo = async (
  row: any,
  caseId: string | number,
) => {
  const sourceFileId = row?.original_file_id || row?.source_file_id || row?.import_log_id
  if (!sourceFileId) {
    ElMessage.warning('当前行缺少所属文件标识')
    return
  }
  if (!caseId || !window.electronAPI?.data?.getImportLog) {
    ElMessage.warning('当前环境无法读取所属文件信息')
    return
  }

  try {
    const res = await window.electronAPI.data.getImportLog({
      caseId,
      id: sourceFileId,
    })
    const fileInfo = res?.data
    if (!fileInfo) {
      ElMessage.warning('未找到该行对应的导入文件记录')
      return
    }

    const rows = [
      ['文件名', fileInfo.file_name],
      ['文件路径', fileInfo.file_path],
      ['工作表', fileInfo.sheet_name || '-'],
      ['数据类型', fileInfo.data_type],
      ['导入条数', fileInfo.imported_count],
      ['导入状态', fileInfo.status],
      ['导入时间', fileInfo.import_time || fileInfo.created_at],
      ['文件哈希', fileInfo.file_hash],
    ]
    const html = `<div style="display:grid;gap:8px;line-height:1.5;">${rows.map(([label, value]) =>
      `<div style="display:grid;grid-template-columns:88px minmax(0,1fr);gap:10px;align-items:start;">
        <span style="color:#6b7785;">${escapeHtml(label)}</span>
        <strong style="min-width:0;color:#263445;font-weight:600;word-break:break-all;">${escapeHtml(value || '-')}</strong>
      </div>`
    ).join('')}</div>`

    await ElMessageBox.alert(html, '所属文件信息', {
      dangerouslyUseHTMLString: true,
      confirmButtonText: '关闭',
    })
  } catch (error: any) {
    ElMessage.error(error?.message || '读取所属文件信息失败')
  }
}

