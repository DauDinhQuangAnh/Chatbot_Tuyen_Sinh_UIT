import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import ExcelJS from 'exceljs'
import { ask } from '../agent.js'
import { server } from '../server.js'
import { checkModel, modelName, planner, pull, verify } from '../rog.js'
import { fixture, listen } from './fixture.js'

const s = fixture()

test('ROG giả lập qua HTTP: tải, kiểm tra GPU, gọi công cụ, dự phòng', async (t) => {
  const calls = []
  let installed = false
  let args = { task: 'stock', sku: 'T10' }
  const stub = createServer(async (req, res) => {
    let raw = ''
    req.setEncoding('utf8')
    for await (const part of req) raw += part
    calls.push([req.url, raw ? JSON.parse(raw) : {}])
    if (req.url === '/api/pull') {
      installed = true
      res.write('{"status":"pulling","completed":20,"total":100}\n{"sta')
      res.end('tus":"success"}\n')
    } else if (req.url === '/api/chat') {
      res.end(
        JSON.stringify({
          message: { tool_calls: [{ function: { name: 'query_steel', arguments: args } }] },
        }),
      )
    } else {
      res.end(JSON.stringify({ models: installed ? [{ name: modelName, size_vram: 2048 }] : [] }))
    }
  })
  const base = await listen(t, stub)
  assert.equal(await checkModel(base), false)
  const progress = []
  await pull(base, (line) => progress.push(line))
  assert.deepEqual(progress, ['pulling 20%', 'success'])
  assert.equal(await checkModel(base), true)
  assert.equal(await verify(s, base), 2048)
  const request = calls.find(([url]) => url === '/api/chat')[1]
  assert.equal(request.model, modelName)
  assert.equal(request.tools[0].function.name, 'query_steel')
  assert.equal(request.stream, false)
  assert.equal(request.options.num_ctx, 4096)
  const app = server(s, planner(base))
  const endpoint = await listen(t, app)
  assert.equal((await (await fetch(endpoint + '/api/overview')).json()).ollama, true)
  const run = async () =>
    (
      await fetch(endpoint + '/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'Tồn kho T10' }),
      })
    ).json()
  const result = await run()
  assert.match(result.mode, /Ollama/)
  assert.equal(result.tables[0].rows.length, 3)
  args = { task: 'stock', sku: 'UNKNOWN' }
  await assert.rejects(verify(s, base))
  const fallback = await run()
  assert.match(fallback.mode, /dự phòng/)
  assert.equal(fallback.plan.sku, 'T10')
})

test('Gọi công cụ bằng mô hình giả lập, tự chuyển cục bộ nếu tham số sai', async (t) => {
  let args = { task: 'sales', group: 'warehouse', from: '2026-03-01', to: '2026-03-31' }
  const config = { model: 'mock', url: 'http://localhost/mock' }
  t.mock.method(globalThis, 'fetch', async (_url, { body }) => {
    const { tools } = JSON.parse(body)
    return Response.json({
      choices: [
        {
          message: {
            tool_calls: [{ function: { name: tools[0].function.name, arguments: JSON.stringify(args) } }],
          },
        },
      ],
    })
  })
  const r = await ask(s, 'Phân bổ tiền bán tháng ba theo kho', null, config)
  assert.match(r.mode, /LLM/)
  assert.equal(r.tables[0].rows.length, 3)
  args = { task: 'sales', group: 'unexpected' }
  const fallback = await ask(s, 'Tồn kho T10', null, config)
  assert.match(fallback.mode, /dự phòng/)
  assert.equal(fallback.plan.task, 'stock')
})

test('API xuất đúng bảng XLSX và từ chối mã báo cáo lạ', async (t) => {
  const app = server(s, null)
  const base = await listen(t, app)
  const r = await fetch(base + '/api/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: 'Xuất Excel các đơn quá hạn' }),
  })
  const result = await r.json()
  assert.equal(result.requestFile, true)
  const res = await fetch(base + '/api/excel/' + result.id)
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(await res.arrayBuffer())
  assert.equal(book.worksheets[1].rowCount, result.tables[0].rows.length + 2)
  assert.equal((await fetch(base + '/api/excel/missing')).status, 404)
})

test('Kiểm tra HTTP và mã kết quả hết hạn', async (t) => {
  const base = await listen(t, server(s, null))
  const post = (body, type = 'application/json') =>
    fetch(base + '/api/ask', { method: 'POST', headers: { 'Content-Type': type }, body })
  assert.equal((await post('{}', 'text/plain')).status, 415)
  assert.equal((await post('!')).status, 400)
  assert.equal((await post(' '.repeat(4097))).status, 413)
  assert.equal((await post(JSON.stringify({ question: ' ' }))).status, 400)
  assert.equal((await post(JSON.stringify({ question: 'T10', previous: 'missing' }))).status, 410)
  assert.equal((await post(JSON.stringify({ question: 'Xuất Excel' }))).status, 422)
  assert.equal((await fetch(base + '/.env')).status, 404)
})

test('Excel giữ câu hỏi gốc và dữ liệu của lượt ngay trước đó', async (t) => {
  const base = await listen(t, server(s, null))
  const send = async (question, previous) =>
    (
      await fetch(base + '/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, previous }),
      })
    ).json()
  const first = await send('Báo giá T10 5 tấn tại Đồng Nai')
  const second = await send('Xuất Excel', first.id)
  assert.deepEqual(second.tables, first.tables)
  const res = await fetch(base + '/api/excel/' + second.id)
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(await res.arrayBuffer())
  assert.equal(book.getWorksheet('Tổng hợp').getCell('B4').value, first.question)
  assert.equal(book.getWorksheet('Điều chuyển').getCell('E3').value, 800)
})
