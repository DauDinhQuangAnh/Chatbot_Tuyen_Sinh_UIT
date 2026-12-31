import { filters, num, money, sum, noRows } from './shared.js'
import { groups } from '../planning/plan.js'
import { dateVN, previousPeriod } from '../dates.js'

const dimensions = {
  category: 'p.category',
  customer: 'o.customer',
  product: 'p.name',
  warehouse: 'o.warehouse',
  day: 'o.delivered',
  month: 'substr(o.delivered,1,7)',
}

const periodLabel = (from, to) => dateVN(from) + ' – ' + dateVN(to)

function change(current, previous) {
  if (!previous) return 'Kỳ trước không ghi nhận doanh thu.'
  const diff = current - previous
  if (!diff) return 'Không đổi so với kỳ trước.'
  return `${diff > 0 ? 'Tăng' : 'Giảm'} ${num((Math.abs(diff) * 100) / previous)}% so với kỳ trước.`
}

function summary(rows, total, trend, top) {
  if (!rows.length) return noRows
  const intro = top ? 'Các mục trong bảng đạt' : 'Doanh thu đạt'
  const orders = num(sum(rows, 'orders'))
  const tons = num(sum(rows, 'kg') / 1000)
  let answer = `${intro} ${money(total)} từ ${orders} đơn đã giao (${tons} tấn).`
  if (rows.length > 1 && !trend) answer += ` Dẫn đầu là ${rows[0].label} với ${money(rows[0].revenue)}.`
  return answer
}

export function sales({ query, plan, scope }) {
  const { from, to, group = 'category', top, compare } = plan
  const { where, params } = filters(plan)
  const trend = ['day', 'month'].includes(group)
  const period = periodLabel(from, to)
  scope.push(period)
  const source = `FROM orders o JOIN products p USING(sku)
                WHERE o.delivered BETWEEN ? AND ? AND ${where}`
  const rows = query(
    'Tổng hợp đơn đã giao',
    `
    SELECT ${dimensions[group]} label, count(*) orders, sum(o.kg) kg, sum(o.kg * o.price) revenue
    ${source}
    GROUP BY 1 ORDER BY ${trend ? 'label' : 'revenue DESC, label'}${top ? ' LIMIT ?' : ''}`,
    [from, to, ...params, ...(top ? [top] : [])],
  )
  const total = sum(rows, 'revenue')
  let answer = summary(rows, total, trend, top)
  const columns = {
    label: groups[group],
    orders: 'Số đơn',
    kg: 'Khối lượng (kg)',
    revenue: 'Doanh thu (₫)',
  }
  const tables = [{ name: 'Doanh thu', columns, rows, chart: 'revenue' }]
  if (compare) {
    const old = previousPeriod(from, to)
    const [previous] = query(
      'Đối chiếu kỳ trước',
      `SELECT coalesce(sum(o.kg * o.price),0) revenue ${source}`,
      [old.from, old.to, ...params],
    )
    answer += ' ' + change(total, previous.revenue)
    tables.push({
      name: 'So sánh',
      columns: { period: 'Kỳ', revenue: 'Doanh thu (₫)' },
      rows: [
        { period: periodLabel(old.from, old.to), revenue: previous.revenue },
        { period, revenue: total },
      ],
    })
  }
  return {
    title: (top ? 'Top ' + top + ' · ' : '') + 'Doanh thu theo ' + groups[group].toLowerCase(),
    answer,
    tables,
    note:
      'Tính theo ngày giao hàng và đơn giá trên đơn, chưa gồm VAT.' +
      (top ? ' Tổng chỉ gồm các dòng xếp hạng hiển thị.' : ''),
    next: ['Top 5 khách hàng', 'Phân tích theo kho', 'Xuất Excel'],
  }
}
