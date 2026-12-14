import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const shaPattern = /^[a-f0-9]{40}$/

export function resolveSourceCommit({ env = process.env, readGit = () => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } = {}) {
  let gitSha
  try { gitSha = readGit() } catch { /* source archives may not contain .git */ }
  const validGit = shaPattern.test(gitSha || '') ? gitSha : null
  const validVercel = shaPattern.test(env.VERCEL_GIT_COMMIT_SHA || '') ? env.VERCEL_GIT_COMMIT_SHA : null
  if (validGit && validVercel && validGit !== validVercel) throw new Error('Commit do checkout difere do commit da Vercel.')
  return validGit || validVercel
}

export function releaseMetadata(application, options) {
  if (!['med', 'portal-cliente'].includes(application)) throw new Error('Aplicação desconhecida.')
  const { version } = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
  if (!/^\d+\.\d+\.\d+(?:-hotfix\.[1-9]\d*)?$/.test(version)) throw new Error('Versão de release inválida.')
  return { version, application, sourceCommit: resolveSourceCommit(options) }
}

export function writeReleaseMetadata(target, application) {
  const metadata = releaseMetadata(application)
  writeFileSync(target, JSON.stringify(metadata, null, 2) + '\n')
  return metadata
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeReleaseMetadata(resolve(root, 'dist/release.json'), 'med')
}
