import { validDate, monthStart } from '../dates.js'

export class Clarify extends Error {}

export const groups = {
  category: 'Nhóm hàng',
  customer: 'Khách hàng',
  product: 'Sản phẩm',
  warehouse: 'Kho',
  day: 'Ngày',
  month: 'Tháng',
}
export const tasks = {
  stock: 'Tồn kho',
  low: 'Đề xuất nhập hàng',
  sales: 'Doanh thu',
  orders: 'Đơn chờ giao',
  late: 'Đơn quá hạn',
  prices: 'Bảng giá',
  quote: 'Báo giá tạm tính',
  forecast: 'Dự báo nhu cầu 7 ngày',
}

const enumeration = (values) => ({ type: 'string', enum: values })
const integer = (maximum) => ({ type: 'integer', minimum: 1, maximum })

// Both planners and the function calling API share these allowed fields.
export function fieldsFor({ catalog, warehouses, customers }) {
  return {
    task: enumeration(Object.keys(tasks)),
    sku: enumeration(catalog.map((p) => p.sku)),
    category: enumeration([...new Set(catalog.map((p) => p.category))]),
    warehouse: enumeration(warehouses),
    customer: enumeration(customers),
    kg: integer(10_000_000),
    group: enumeration(Object.keys(groups)),
    top: integer(50),
    compare: { type: 'boolean' },
    from: { type: 'string' },
    to: { type: 'string' },
  }
}

function matches(field, value) {
  if (field.enum) return field.enum.includes(value)
  if (field.type === 'integer')
    return Number.isSafeInteger(value) && value >= field.minimum && value <= field.maximum
  return typeof value === field.type
}

export function validate(source, input) {
  if (!input?.task) throw new Clarify('Chưa xác định được yêu cầu.')
  const fields = fieldsFor(source)
  const plan = {}
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue
    if (!Object.hasOwn(fields, key) || !matches(fields[key], value))
      throw new Clarify(
        'Hãy kiểm tra mã hàng và số lượng. Dùng số kg nguyên dương và chọn Top từ 1 đến 50.',
      )
    plan[key] = value
  }
  const { task, sku, category, customer } = plan
  if (sku && category && !source.catalog.some((p) => p.sku === sku && p.category === category))
    throw new Clarify('Mã sản phẩm và nhóm hàng không khớp.')
  if (customer && !['sales', 'orders', 'late'].includes(task))
    throw new Clarify('Chỉ lọc khách hàng cho doanh thu hoặc đơn hàng.')
  if (plan.kg && task !== 'quote') throw new Clarify('Hãy dùng khối lượng cho yêu cầu báo giá.')
  if (task === 'sales') return validateSales(plan, source.asOf)
  if (plan.from || plan.to || plan.group || plan.top || plan.compare)
    throw new Clarify('Chỉ doanh thu có thể lọc theo thời gian, nhóm và xếp hạng.')
  return plan
}

function validateSales(plan, asOf) {
  plan.from ??= monthStart(asOf)
  plan.to ??= asOf
  if (!validDate(plan.from) || !validDate(plan.to) || plan.from > plan.to)
    throw new Clarify('Hãy nhập khoảng ngày hợp lệ theo dạng dd/mm/yyyy.')
  if (plan.top && (plan.compare || ['day', 'month'].includes(plan.group)))
    throw new Clarify('Vui lòng tách câu hỏi Top và so sánh theo thời gian.')
  return plan
}
