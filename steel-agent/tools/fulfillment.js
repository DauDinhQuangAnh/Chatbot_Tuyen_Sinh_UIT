import { filters, num, money, sum, noRows } from './shared.js'

const stockColumns = {
  sku: 'Mã',
  name: 'Sản phẩm',
  warehouse: 'Kho',
  on_hand: 'Tồn (kg)',
  reserved: 'Đã giữ (kg)',
  available: 'Khả dụng (kg)',
  minimum: 'Tối thiểu (kg)',
  shortage: 'Cần nhập (kg)',
}
const orderColumns = {
  id: 'Mã đơn',
  customer: 'Khách hàng',
  sku: 'Mã',
  name: 'Sản phẩm',
  warehouse: 'Kho',
  kg: 'Khối lượng (kg)',
  due: 'Hạn giao',
  amount: 'Giá trị (₫)',
}

function stockSummary(rows, low) {
  if (!rows.length) return low ? 'Không có mã nào dưới ngưỡng trong phạm vi đã chọn.' : noRows
  if (low) {
    const first = rows[0]
    return (
      `Cần nhập thêm ${num(sum(rows, 'shortage'))} kg cho ${rows.length} vị trí dưới ngưỡng. ` +
      `Ưu tiên ${first.sku} tại ${first.warehouse}, thiếu ${num(first.shortage)} kg.`
    )
  }
  return (
    `Có thể bán ${num(sum(rows, 'available') / 1000)} tấn. ` +
    `Tồn thực tế ${num(sum(rows, 'on_hand'))} kg, đã giữ ${num(sum(rows, 'reserved'))} kg cho các đơn chờ giao.`
  )
}

export function inventory({ query, plan }) {
  const { where, params } = filters(plan)
  const low = plan.task === 'low'
  const rows = query(
    'Kiểm tra tồn và đơn giữ hàng',
    `
    SELECT p.sku, p.name, i.warehouse, on_hand, reserved, available, minimum,
           max(0, minimum - available) shortage
    FROM inventory i JOIN products p USING(sku)
    WHERE ${where} ${low ? 'AND available < minimum' : ''}
    ORDER BY shortage DESC, available DESC, p.sku`,
    params,
  )
  return {
    answer: stockSummary(rows, low),
    note: 'Khả dụng = tồn thực tế − đã giữ. Cần nhập = phần thiếu so với mức tối thiểu của từng mã tại từng kho.',
    tables: [{ name: 'Chi tiết kho', columns: stockColumns, rows }],
    next: low ? ['Xuất Excel', 'Xem bảng giá'] : ['Mã nào dưới ngưỡng?', 'Xem bảng giá'],
  }
}

export function orders({ query, plan, asOf }) {
  const { where, params } = filters(plan)
  const lateOnly = plan.task === 'late'
  const rows = query(
    'Đối chiếu hạn giao',
    `
    SELECT o.id, o.customer, p.sku, p.name, o.warehouse, o.kg, o.due, o.kg*o.price amount
    FROM orders o JOIN products p USING(sku)
    WHERE ${where} AND delivered IS NULL ${lateOnly ? 'AND due < ?' : ''}
    ORDER BY due, o.id`,
    lateOnly ? [...params, asOf] : params,
  )

  let answer = noRows
  if (rows.length) {
    const status = lateOnly ? 'quá hạn' : 'chưa giao'
    answer = `${rows.length} đơn ${status}, tổng ${num(sum(rows, 'kg'))} kg, trị giá ${money(sum(rows, 'amount'))}.`
    if (!lateOnly) answer += ` Trong đó có ${rows.filter((row) => row.due < asOf).length} đơn quá hạn.`
  }
  return {
    answer,
    tables: [{ name: 'Lịch giao', columns: orderColumns, rows }],
    next: ['Chỉ các đơn quá hạn', 'Xuất Excel'],
  }
}
