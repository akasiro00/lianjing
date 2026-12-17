const linkedDataTableNames: Record<string, string> = {
  bank_transactions: '银行流水',
  call_logs: '通话记录',
  accommodation_logs: '住宿记录',
  vehicles: '机动车登记',
  vehicle_violations: '违章记录',
  business_entities: '工商登记',
  real_estate_records: '不动产',
  flight_departure_records: '民航离港',
  flight_records: '民航订票',
  flight_booking_records: '民航订票',
  railway_records: '铁路订票',
  personal_infos: '人员信息',
  drivers: '驾驶人',
  entry_exit_records: '出入境',
}

export function getProfileLinkedDataTableName(table: string) {
  return linkedDataTableNames[table] || table
}
