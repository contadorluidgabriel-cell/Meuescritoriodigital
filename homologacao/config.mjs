import {readFileSync} from 'node:fs'

export const configPath = new URL('.env.local', import.meta.url)

export function readConfig() {
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  const allowed = new Set(['localhost', '127.0.0.1'])
  if (!allowed.has(new URL(config.api).hostname) || !allowed.has(new URL(config.db).hostname) ||
      !allowed.has(new URL(config.backendDb).hostname) || !allowed.has(new URL(config.origin).hostname)) {
    throw Error('A homologação aceita somente serviços locais.')
  }
  return config
}
