import { fieldsFor, validate } from './plan.js'

function tool(source) {
  return {
    type: 'function',
    function: {
      name: 'query_steel',
      description: 'Truy vấn dữ liệu bán thép, kho và báo giá',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['task'],
        properties: fieldsFor(source),
      },
    },
  }
}

function instruction(source, previous) {
  return `Chỉ gọi query_steel một lần khi hiểu yêu cầu.
Không viết SQL.
Ngoài phạm vi thì không gọi.
Hôm nay ${source.asOf}.
Chỉ sales dùng from/to dạng YYYY-MM-DD bao gồm hai đầu, mặc định tháng này, group theo chiều phân tích, compare so kỳ trước.
stock tồn, low dưới ngưỡng, orders chờ giao, late trễ, prices xem giá, forecast dự báo 7 ngày, quote báo giá theo kg (1 tấn = 1000 kg).
Bỏ trường không cần, không điền null.
Ví dụ "Tồn kho T10" gọi {"task":"stock","sku":"T10"}.
Khi hỏi tiếp "Còn ở Đồng Nai?" giữ tác vụ, mã và kg, thay warehouse.
Danh mục ${JSON.stringify(source.catalog)}.
Lần trước ${JSON.stringify(previous || {})}`
}

function options(ollama) {
  if (!ollama) return { tool_choice: 'auto' }
  return {
    stream: false,
    keep_alive: '15m',
    options: { temperature: 0, num_ctx: 4096, num_predict: 320 },
  }
}

export async function modelPlan(source, question, previous, config) {
  const ollama = config.provider === 'ollama'
  const response = await fetch(config.url, {
    method: 'POST',
    redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      ...(config.key ? { Authorization: 'Bearer ' + config.key } : {}),
    },
    signal: AbortSignal.timeout(config.timeout ?? (ollama ? 60000 : 10000)),
    body: JSON.stringify({
      model: config.model,
      tools: [tool(source)],
      ...options(ollama),
      messages: [
        { role: 'system', content: instruction(source, previous) },
        { role: 'user', content: question },
      ],
    }),
  })
  if (!response.ok) throw Error('HTTP ' + response.status)
  const body = await response.json()
  const calls = (ollama ? body.message : body.choices?.[0]?.message)?.tool_calls
  if (calls?.length !== 1 || calls[0].function.name !== 'query_steel') throw Error('No valid tool')
  const args = calls[0].function.arguments
  return validate(source, typeof args === 'string' ? JSON.parse(args) : args)
}

export function fallbackReason(error) {
  if (error.name === 'TimeoutError') return 'hết thời gian'
  if (error.cause?.code || error.message.startsWith('HTTP ')) return 'lỗi kết nối'
  return 'tham số không hợp lệ'
}
