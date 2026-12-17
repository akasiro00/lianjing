export function getVirtualRowIdentity(rowData: any) {
  return rowData?._result_id || rowData?.id || rowData?.row_index
}
