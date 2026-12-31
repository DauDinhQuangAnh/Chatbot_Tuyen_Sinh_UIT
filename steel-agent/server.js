import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { dbFile, local, model, port } from './config.js'
import { openDatabase } from './database.js'
import { ask, Clarify } from './agent.js'
import { overview } from './tools/overview.js'
import { workbook } from './report.js'

const maxResults = 250
const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
}
const assets = {
  '/': 'public/index.html',
  '/app.js': 'public/app.js',
  '/views.js': 'public/views.js',
  '/style.css': 'public/style.css',
  '/steel.svg': 'public/steel.svg',
  '/icons.js': 'node_modules/lucide/dist/umd/lucide.min.js',
}
for (const lang of ['latin', 'vietnamese', 'latin-ext'])
  for (const weight of [400, 500, 600, 700])
    assets['/' + lang + weight + '.woff2'] =
      'node_modules/@fontsource/be-vietnam-pro/files/be-vietnam-pro-' +
      lang +
      '-' +
      weight +
      '-normal.woff2'

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

async function serveFile(res, file) {
  const content = await readFile(local(file))
  res.setHeader('Content-Type', types[file.split('.').at(-1)])
  res.end(content)
}

class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

async function readQuestion(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json')
    throw new RequestError(415, 'Cần JSON.')
  let body = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    body += chunk
    if (body.length > 4096) throw new RequestError(413, 'Nội dung quá dài.')
  }
  let data
  try {
    data = JSON.parse(body)
  } catch {
    throw new RequestError(400, 'JSON không hợp lệ.')
  }
  if (typeof data?.question !== 'string' || !data.question.trim() || data.question.length > 500)
    throw new RequestError(400, 'Câu hỏi cần từ 1 đến 500 ký tự.')
  return { question: data.question.trim(), previous: data.previous }
}

async function answer(req, source, planner, memory) {
  const { question, previous } = await readQuestion(req)
  const last = memory.get(previous)
  if (previous && !last) throw new RequestError(410, 'Phiên đã hết hạn. Hãy bắt đầu cuộc trò chuyện mới.')
  const start = performance.now()
  const result = await ask(source, question, last, planner)
  const row = { ...result, id: randomUUID(), question, ms: +(performance.now() - start).toFixed(1) }
  memory.set(row.id, row)
  if (memory.size > maxResults) memory.delete(memory.keys().next().value)
  return row
}

async function download(res, result) {
  if (!result) throw new RequestError(404, 'Báo cáo đã hết hạn. Hãy hỏi lại để tạo báo cáo mới.')
  const buffer = await workbook(result)
  const filename = `SteelPilot-${result.plan.task}-${result.asOf}.xlsx`
  res.writeHead(200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="${filename}"`,
  })
  res.end(buffer)
}

export function server(source, planner = model) {
  const memory = new Map()
  const provider = {
    model: Boolean(planner?.url && planner?.model),
    ollama: planner?.provider === 'ollama',
  }
  return createServer(async (req, res) => {
    const path = req.url
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'",
    )
    try {
      if (req.method === 'GET') {
        if (Object.hasOwn(assets, path)) return await serveFile(res, assets[path])
        if (path === '/api/overview') return json(res, 200, { ...overview(source), ...provider })
        if (path.startsWith('/api/excel/'))
          return await download(res, memory.get(path.slice('/api/excel/'.length)))
      }
      if (req.method === 'POST' && path === '/api/ask')
        return json(res, 200, await answer(req, source, planner, memory))
      json(res, 404, { error: 'Không tìm thấy.' })
    } catch (error) {
      if (error instanceof RequestError) return json(res, error.status, { error: error.message })
      if (error instanceof Clarify) return json(res, 422, { error: error.message })
      console.error(error)
      json(res, 500, { error: 'Không thể đọc dữ liệu hoặc tạo báo cáo. Kiểm tra nhật ký máy chủ.' })
    }
  })
}

export function start(source, planner, listenPort) {
  const app = server(source, planner)
  app.on('error', (err) => {
    source.db.close()
    console.error(
      err.code === 'EADDRINUSE'
        ? 'Cổng ' + listenPort + ' đang được dùng. Dừng phiên SteelPilot cũ rồi thử lại.'
        : err.message,
    )
    process.exitCode = 1
  })
  app.listen(listenPort, '127.0.0.1', () =>
    console.log(`SteelPilot http://127.0.0.1:${listenPort} | SQLite ${source.asOf} | Ctrl+C để dừng.`),
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) start(openDatabase(dbFile), model, port)
