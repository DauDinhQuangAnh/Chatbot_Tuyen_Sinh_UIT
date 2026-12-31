const formatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 })
export const num = formatter.format
export const money = (n) => num(n) + ' ₫'
export const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0)
export const noRows = 'Không có dữ liệu phù hợp với bộ lọc này.'

// SQL identifiers are fixed. Values always go through SQLite parameters.
export function filters({ sku, category, warehouse, customer }) {
  const clauses = []
  const params = []
  for (const [column, value] of [
    ['p.sku', sku],
    ['p.category', category],
    ['warehouse', warehouse],
    ['customer', customer],
  ]) {
    if (value === undefined) continue
    clauses.push(column + ' = ?')
    params.push(value)
  }
  return { where: clauses.join(' AND ') || '1=1', params }
}
