import { fileURLToPath } from 'node:url'
import { openDatabase } from './database.js'
import { modelPlan } from './planning/model.js'
import { start } from './server.js'

import { dbFile, rogModel as modelName, port } from './config.js'
export { modelName }
const local = 'http://127.0.0.1:11434'
const tunnel = 'http://127.0.0.1:11435'

export function planner(base) {
  return { provider: 'ollama', model: modelName, url: base + '/api/chat' }
}

async function read(base, path) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(5000), redirect: 'error' })
  if (!response.ok) throw Error(path + ' HTTP ' + response.status)
  return response.json()
}

export async function checkModel(base) {
  const { models } = await read(base, '/api/tags')
  return models.some((m) => m.name === modelName || m.model === modelName)
}

// Only the explicit setup command on the laptop downloads a model.
export async function pull(base, log = console.log) {
  const response = await fetch(base + '/api/pull', {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: modelName, stream: true }),
    signal: AbortSignal.timeout(2 * 60 * 60 * 1000),
  })
  if (!response.ok) throw Error('Ollama pull HTTP ' + response.status)
  let pending = '',
    last = ''
  function update(line) {
    if (!line.trim()) return
    const data = JSON.parse(line)
    if (data.error) throw Error(data.error)
    const info =
      data.status +
      (data.total && data.completed ? ' ' + Math.floor((100 * data.completed) / data.total) + '%' : '')
    if (info !== last) log(info)
    last = info
  }
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    const lines = (pending + chunk).split('\n')
    pending = lines.pop()
    lines.forEach(update)
  }
  update(pending)
  if (last !== 'success') throw Error('Tải chưa xong. Chạy lại bước 1 trên ROG.')
}

export async function verify(source, base) {
  const plan = await modelPlan(source, 'Tồn kho T10', undefined, { ...planner(base), timeout: 120000 })
  if (plan.task !== 'stock' || plan.sku !== 'T10' || plan.warehouse)
    throw Error('Mô hình chưa chọn đúng tác vụ tồn kho T10. Chạy lại bước kiểm tra.')
  const { models } = await read(base, '/api/ps')
  const m = models.find((x) => x.name === modelName || x.model === modelName)
  return m?.size_vram
}

async function run(mode) {
  if (!['setup', 'local', 'remote'].includes(mode)) throw Error('Chọn setup, local hoặc remote.')
  const remote = mode === 'remote'
  const base = remote ? tunnel : local
  console.log('SteelPilot | ' + modelName + ' | ' + base)
  let installed
  try {
    installed = await checkModel(base)
  } catch (e) {
    console.error(
      remote
        ? 'Kiểm tra đường hầm SSH cổng 11435 và Ollama trên ROG.'
        : 'Hãy cài và mở Ollama trên ROG, đợi biểu tượng xuất hiện rồi thử lại.\nhttps://ollama.com/download/windows',
    )
    throw Error(e.cause?.code || e.message)
  }
  if (!installed) {
    if (mode !== 'setup') throw Error('Chưa có mô hình. Hãy chạy 1-Setup-ROG.cmd trên ROG trước.')
    console.log('Đang tải mô hình đã chọn. Giữ cửa sổ này mở.')
    await pull(base)
    if (!(await checkModel(base))) throw Error('Ollama chưa nhận mô hình sau khi tải.')
  }
  const source = openDatabase(dbFile)
  if (mode === 'setup') {
    try {
      console.log('Đang kiểm tra gọi công cụ bằng tiếng Việt. Lần đầu có thể mất đến 2 phút.')
      const bytes = await verify(source, base)
      console.log('OK | query_steel | stock | T10')
      if (bytes > 0) console.log('VRAM mô hình đang dùng: ' + (bytes / 1024 ** 3).toFixed(2) + ' GiB.')
      else console.log('Chưa xác nhận chạy trên GPU. Xem ollama ps và kiểm tra driver NVIDIA.')
      console.log('Hoàn tất. Mở 2-Chay-ROG.cmd để bắt đầu.')
    } finally {
      source.db.close()
    }
    return
  }
  start(source, planner(base), remote ? 4318 : port)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run(process.argv[2]).catch((e) => {
    console.error('Không hoàn tất. ' + e.message)
    console.error('Nếu cần demo khi không có AI, mở Chay-demo.cmd.')
    process.exitCode = 1
  })
}
