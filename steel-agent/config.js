import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const local = (name) => fileURLToPath(new URL(name, import.meta.url))
if (existsSync(local('.env'))) process.loadEnvFile(local('.env'))

const env = process.env
export const dbFile = local('data/demo.sqlite')
export const port = Number(env.PORT || 4317)
export const model = { url: env.LLM_URL, key: env.LLM_KEY, model: env.LLM_MODEL }
export const rogModel = env.ROG_MODEL || 'qwen3:4b-instruct-2507-q4_K_M'
const pythonPaths = [local('runtime/python/python.exe'), 'D:/hoctap/python/python.exe']
export const python = env.PYTHON_EXE || pythonPaths.find((path) => existsSync(path)) || 'python'
