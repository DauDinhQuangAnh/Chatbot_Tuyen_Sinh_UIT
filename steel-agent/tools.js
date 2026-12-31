import { tasks } from './planning/plan.js'
import { inventory, orders } from './tools/fulfillment.js'
import { sales } from './tools/sales.js'
import { pricing } from './tools/pricing.js'
import { forecast } from './forecast.js'

const handlers = {
  stock: inventory,
  low: inventory,
  orders,
  late: orders,
  sales,
  prices: pricing,
  quote: pricing,
  forecast,
}

export async function execute({ statement, asOf }, plan) {
  const { task, sku, category, warehouse, customer } = plan
  if (!Object.hasOwn(handlers, task)) throw Error('Unknown task')
  const trace = []
  function query(label, sql, params = []) {
    const begin = performance.now()
    const rows = statement(sql).all(...params)
    trace.push({
      label,
      sql: sql.trim(),
      params,
      count: rows.length,
      ms: +(performance.now() - begin).toFixed(2),
    })
    return rows
  }
  const scope = [sku || category, warehouse, customer].filter(Boolean)
  const result = await handlers[task]({ query, plan, asOf, scope })
  return { title: tasks[task], plan, asOf, scope, trace, ...result }
}
