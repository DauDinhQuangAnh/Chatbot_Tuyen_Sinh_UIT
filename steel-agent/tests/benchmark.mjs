// Local HTTP latency including JSON transfer. No browser rendering, LLM or Excel.
import { performance } from 'node:perf_hooks'
const base = process.env.DEMO_URL || 'http://127.0.0.1:4317'
const scenarios = [
  'Doanh thu tháng này so với tháng trước',
  'Báo giá 5 tấn T10 tại Đồng Nai',
  'Tồn kho',
  'Đơn quá hạn',
  'Top 5 khách hàng',
]
async function measure(question) {
  const start = performance.now()
  const response = await fetch(base + '/api/ask', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question }),
  })
  const r = await response.json()
  if (!response.ok) throw Error(r.error)
  return performance.now() - start
}
function summary(samples) {
  samples.sort((a, b) => a - b)
  return {
    count: samples.length,
    median_ms: samples[Math.ceil(samples.length * 0.5) - 1].toFixed(2),
    p95_ms: samples[Math.ceil(samples.length * 0.95) - 1].toFixed(2),
  }
}
const stats = await (await fetch(base + '/api/overview')).json()
if (stats.model) throw Error('Chỉ chạy đo hiệu năng ở chế độ cục bộ.')
for (const q of scenarios) await measure(q)
const regular = [],
  forecast = []
for (let i = 0; i < 100; i++) regular.push(await measure(scenarios[i % scenarios.length]))
for (let i = 0; i < 10; i++) forecast.push(await measure('Dự báo nhu cầu 7 ngày tới'))
console.table({ regular: summary(regular), forecast: summary(forecast) })
