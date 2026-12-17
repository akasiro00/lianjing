export interface DataWarehouseFilterDimension {
  label: string
  field: string
}

export const dataWarehouseFilterDimensions: Record<string, DataWarehouseFilterDimension[]> = {
  bank: [
    { label: '按姓名', field: 'account_name' },
    { label: '按卡号', field: 'card_number' },
  ],
  call: [
    { label: '按姓名', field: 'account_name' },
    { label: '按手机号', field: 'phone' },
  ],
  hotel: [
    { label: '按姓名', field: 'name' },
    { label: '按身份证', field: 'id_card' },
  ],
  flight_departure: [
    { label: '按姓名', field: 'name' },
    { label: '按身份证', field: 'id_card' },
  ],
  flight_booking: [
    { label: '按姓名', field: 'name' },
    { label: '按身份证', field: 'id_card' },
  ],
  train: [
    { label: '按姓名', field: 'name' },
    { label: '按身份证', field: 'id_card' },
  ],
}
