import { execFile } from 'node:child_process'
import { local, python } from './config.js'
import { shift, dateVN } from './dates.js'
import { filters, num, sum } from './tools/shared.js'

const script = local('forecast.py')
const columns = {
  sku: 'Mã',
  name: 'Sản phẩm',
  available: 'Khả dụng (kg)',
  demand: 'Dự báo (kg)',
  shortage: 'Thiếu (kg)',
  method: 'Phương pháp',
  mae: 'MAE (kg)',
}

async function predict(history) {
  const stdout = await new Promise((resolve, reject) => {
    const worker = execFile(
      python,
      ['-S', '-X', 'utf8', script],
      { timeout: 10000, windowsHide: true },
      (err, output) => (err ? reject(err) : resolve(output)),
    )
    worker.stdin.on('error', reject)
    worker.stdin.end(JSON.stringify(history))
  })
  return JSON.parse(stdout)
}

function weeklySales(query, where, params, asOf) {
  const since = shift(asOf, -83)
  return query(
    'Gom 12 tuần giao hàng',
    `
    SELECT p.sku, CAST((julianday(delivered)-julianday(?))/7 AS INTEGER) AS week, sum(kg) kg
    FROM orders JOIN products p USING(sku)
    WHERE ${where} AND delivered BETWEEN ? AND ? GROUP BY p.sku, week`,
    [since, ...params, since, asOf],
  )
}

export async function forecast({ query, plan, asOf, scope }) {
  const { where, params } = filters(plan)
  const inventory = query(
    'Đọc lượng khả dụng',
    `
    SELECT p.sku, p.name, sum(available) available
    FROM inventory JOIN products p USING(sku) WHERE ${where} GROUP BY p.sku`,
    params,
  )
  // Include zero-sale weeks so all SKUs use the same four validation weeks.
  const history = Object.fromEntries(inventory.map(({ sku }) => [sku, Array(12).fill(0)]))
  for (const { sku, week, kg } of weeklySales(query, where, params, asOf)) history[sku][week] = kg
  const predictions = await predict(history)
  const rows = inventory.map((row) => {
    const prediction = predictions[row.sku]
    return { ...row, ...prediction, shortage: Math.max(0, prediction.demand - row.available) }
  })
  rows.sort((a, b) => b.shortage - a.shortage || b.demand - a.demand)
  const gap = sum(rows, 'shortage')
  const statement = gap
    ? 'Thiếu ' + num(gap) + ' kg nếu chỉ dùng lượng khả dụng.'
    : 'Lượng khả dụng đủ theo dự báo cho từng mã.'
  scope.push(dateVN(shift(asOf, 1)) + ' – ' + dateVN(shift(asOf, 7)))
  return {
    answer: `Ước tính cần ${num(sum(rows, 'demand'))} kg trong tuần tới. ${statement}`,
    note: 'Python chọn giữa tuần trước, trung bình 4 hoặc 8 tuần theo sai số tuyệt đối trung bình (MAE) nhỏ nhất trên 4 tuần kiểm tra. Dựa trên lượng đã giao, gộp kho nếu không lọc. Không tính hàng đang về.',
    tables: [{ name: 'Dự báo', columns, rows }],
    next: ['Dự báo tại Bình Dương', 'Dự báo tại Đồng Nai', 'Xuất Excel'],
  }
}
