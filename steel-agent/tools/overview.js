import { shift, monthStart } from '../dates.js'

export function overview({ statement, asOf }) {
  const month = monthStart(asOf)
  const sales = statement(`
    SELECT coalesce(sum(kg*price),0) amount, count(*) orders
    FROM orders WHERE delivered BETWEEN ? AND ?`).get(month, asOf)
  const warehouses = statement(`
    SELECT warehouse, sum(available) kg, sum(available<minimum) low, sum(reserved) reserved
    FROM inventory GROUP BY warehouse ORDER BY kg DESC`).all()
  const schedule = statement(`
    SELECT count(*) pending, coalesce(sum(due<?),0) late
    FROM orders WHERE delivered IS NULL`).get(asOf)
  const trend = statement(`
    SELECT substr(delivered,1,7) label, sum(kg*price) revenue
    FROM orders WHERE delivered BETWEEN ? AND ? GROUP BY 1 ORDER BY 1`).all(shift(month, 0, -5), asOf)
  return { asOf, sales, warehouses, schedule, trend }
}
