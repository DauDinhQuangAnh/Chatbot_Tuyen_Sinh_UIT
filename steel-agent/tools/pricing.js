import { tasks } from '../planning/plan.js'
import { filters, num, money, noRows } from './shared.js'

const pricesColumns = { sku: 'Mã', name: 'Sản phẩm', category: 'Nhóm hàng', price: 'Đơn giá (₫/kg)' }
const quoteColumns = {
  sku: 'Mã',
  name: 'Sản phẩm',
  kg: 'Khối lượng (kg)',
  price: 'Đơn giá (₫/kg)',
  amount: 'Thành tiền (₫)',
}
const stockColumns = {
  warehouse: 'Kho',
  available: 'Khả dụng (kg)',
  take: 'Dự kiến lấy (kg)',
  after: 'Còn lại (kg)',
  minimum: 'Tối thiểu (kg)',
}
const transferColumns = {
  warehouse: 'Kho nguồn',
  available: 'Khả dụng (kg)',
  minimum: 'Tối thiểu (kg)',
  surplus: 'Có thể chuyển (kg)',
  transfer: 'Đề xuất (kg)',
}
const note = 'Giá mô phỏng, chưa gồm VAT, gia công và vận chuyển. Không phát sinh đơn hay giữ hàng.'

function priceList(rows, { task, kg }) {
  let answer = noRows
  if (rows.length && task === 'quote') {
    const missing = []
    if (rows.length !== 1) missing.push('một mã hàng')
    if (!kg) missing.push('khối lượng (kg hoặc tấn)')
    answer = 'Hãy cho biết ' + missing.join(' và ') + ' để tính giá.'
  } else if (rows.length) {
    answer = `Có ${rows.length} mã hàng.`
    if (rows.length === 1) answer += ` ${rows[0].name} có giá ${money(rows[0].price)}/kg.`
  }
  return {
    title: tasks.prices,
    answer,
    note,
    tables: [{ name: 'Bảng giá', columns: pricesColumns, rows }],
    next: rows.slice(0, 2).map((row) => `Báo giá ${row.sku} ${kg || 5000} kg`),
  }
}

function allocate(query, sku, warehouse, kg) {
  const stock = query(
    'Kiểm tra khả năng giao',
    `
    SELECT warehouse, available, minimum FROM inventory
    WHERE sku = ? ${warehouse ? 'AND warehouse = ?' : ''}
    ORDER BY available DESC, warehouse`,
    warehouse ? [sku, warehouse] : [sku],
  )
  let remaining = kg
  for (const row of stock) {
    row.take = Math.min(remaining, Math.max(0, row.available))
    remaining -= row.take
    row.after = row.available - row.take
  }
  return { stock, remaining }
}

function deliverySummary(stock, remaining) {
  const allocations = stock.filter((r) => r.take).map((r) => `${r.warehouse} (${num(r.take)} kg)`)
  let answer = remaining
    ? `Còn thiếu ${num(remaining)} kg, chưa thể giao đủ.`
    : 'Có thể giao từ ' + allocations.join(', ') + '.'
  if (stock.some((r) => r.take && r.after < r.minimum))
    answer += ' Lưu ý tồn sau giao sẽ dưới ngưỡng tối thiểu.'
  return answer
}

// Unlike direct sales, transfers may only use surplus above the source minimum.
function transfers(query, sku, warehouse, remaining) {
  const candidates = query(
    'Tìm kho có thể điều chuyển',
    `
    SELECT warehouse, available, minimum, available-minimum surplus
    FROM inventory WHERE sku=? AND warehouse<>? AND available>minimum
    ORDER BY surplus DESC, warehouse`,
    [sku, warehouse],
  )
  const rows = []
  for (const row of candidates) {
    if (!remaining) break
    const transfer = Math.min(remaining, row.surplus)
    rows.push({ ...row, transfer })
    remaining -= transfer
  }
  let answer = ''
  if (rows.length) {
    const sources = rows.map((r) => num(r.transfer) + ' kg từ ' + r.warehouse)
    answer += ' Đề xuất chuyển ' + sources.join(', ') + ' để bù thiếu.'
  }
  if (remaining) answer += ' Cần tìm thêm nguồn cho ' + num(remaining) + ' kg.'
  return { answer, rows }
}

export function pricing({ query, plan }) {
  const { where, params } = filters(plan)
  const prices = query(
    'Tra đơn giá theo mã',
    `
    SELECT DISTINCT p.sku, p.name, p.category, p.price FROM products p
    JOIN stock s USING(sku) WHERE ${where} ORDER BY p.sku`,
    params,
  )
  const { warehouse, kg } = plan
  if (plan.task === 'prices' || prices.length !== 1 || !kg) return priceList(prices, plan)

  const [product] = prices
  const amount = kg * product.price
  const { stock, remaining } = allocate(query, product.sku, warehouse, kg)
  const tables = [
    { name: 'Báo giá', columns: quoteColumns, rows: [{ ...product, kg, amount }] },
    { name: 'Phương án giao', columns: stockColumns, rows: stock },
  ]
  let answer = `${num(kg)} kg ${product.name} có giá ${money(amount)}. ` + deliverySummary(stock, remaining)
  if (warehouse && remaining) {
    const extra = transfers(query, product.sku, warehouse, remaining)
    answer += extra.answer
    if (extra.rows.length) tables.push({ name: 'Điều chuyển', columns: transferColumns, rows: extra.rows })
  }
  return { answer, note, tables, next: ['Xuất báo giá Excel', 'Xem tồn kho mã này'] }
}
