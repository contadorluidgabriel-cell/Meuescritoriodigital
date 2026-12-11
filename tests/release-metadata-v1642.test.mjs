import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolveSourceCommit, releaseMetadata } from '../scripts/release-metadata.mjs'

const a = 'a'.repeat(40)
const b = 'b'.repeat(40)
const noGit = () => { throw new Error('sem git') }

test('release: versionamento único para MED e Portal', () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  for (const application of ['med', 'portal-cliente']) {
    assert.deepEqual(releaseMetadata(application, { env: {}, readGit: () => a }), { version, application, sourceCommit: a })
  }
  assert.throws(() => releaseMetadata('outro'))
})
test('release: usa commit Git e aceita metadado Vercel válido sem Git', () => {
  assert.equal(resolveSourceCommit({ env: {}, readGit: () => a }), a)
  assert.equal(resolveSourceCommit({ env: { VERCEL_GIT_COMMIT_SHA: a }, readGit: noGit }), a)
})
test('release: não inventa SHA nem publica valores inválidos de ambiente', () => {
  assert.equal(resolveSourceCommit({ env: { VERCEL_GIT_COMMIT_SHA: 'invalido' }, readGit: noGit }), null)
})
test('release: rejeita divergência entre checkout e Vercel', () => {
  assert.throws(() => resolveSourceCommit({ env: { VERCEL_GIT_COMMIT_SHA: b }, readGit: () => a }))
})
