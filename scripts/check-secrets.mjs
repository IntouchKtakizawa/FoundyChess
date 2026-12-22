// Fails when a file that git would publish, or the production build, holds something
// that looks like a private credential. Firebase web keys are public identifiers, but
// they belong in the build environment and not in the source, so they are reported too.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const PATTERNS = {
  'private key': /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/,
  'service account': /"type"\s*:\s*"service_account"/,
  'Anthropic key': /\bsk-ant-[A-Za-z0-9_-]{20,}/,
  'OpenAI key': /\bsk-(?:proj-)?[A-Za-z0-9]{32,}/,
  'GitHub token': /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})/,
  'Lichess token': /\bli[po]_[A-Za-z0-9]{20,}/,
  'AWS key': /\bAKIA[0-9A-Z]{16}\b/,
}
const SOURCE_ONLY = { 'Google API key': /\bAIza[0-9A-Za-z_-]{35}\b/ }

const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name)
  return statSync(path).isDirectory() ? walk(path) : [path]
})
const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter((path) => path && existsSync(path))
const built = existsSync('dist') ? walk('dist') : []

const found = []
for (const path of tracked) if (/(^|\/)\.env(\.|$)/.test(path) && !path.endsWith('.env.example')) found.push(`${path}: environment file would be committed`)
for (const [files, patterns] of [[tracked, { ...PATTERNS, ...SOURCE_ONLY }], [built, PATTERNS]]) {
  for (const path of files) {
    const text = readFileSync(path, 'latin1')
    for (const [name, pattern] of Object.entries(patterns)) if (pattern.test(text)) found.push(`${path}: ${name}`)
  }
}
if (found.length) {
  console.error(found.join('\n'))
  process.exit(1)
}
console.log(`No secrets in ${tracked.length} source files and ${built.length} build files.`)
