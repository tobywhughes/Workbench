import type { Inspection } from '../contracts.ts'
import { spawnSync } from 'node:child_process'

// Search committed files only. Never run repository code or pass file contents to Pi.
export function inspect(cwd: string, terms: string[]): Inspection {
  if (
    !terms.length ||
    terms.length > 5 ||
    terms.some((t) => !t.trim() || t.length > 64 || /[\r\n]/.test(t))
  ) {
    throw Error('Invalid search terms')
  }
  function paths(...args: string[]) {
    const result = spawnSync('git', args, {
      cwd,
      windowsHide: true,
      timeout: 6000,
      maxBuffer: 8 * 1024 * 1024,
      encoding: 'utf8',
    })
    if (result.error || (result.status !== 0 && !(args[0] === 'grep' && result.status === 1)))
      return null
    return result.stdout
      .split('\0')
      .map((p) => p.replace(/^HEAD:/, ''))
      .filter(
        (p) =>
          p &&
          p.length <= 180 &&
          !/(^|\/)(\.|vendor\/|node_modules\/|dist\/|build\/)|\.(pem|key|p12)$/i.test(p),
      )
  }
  const files = paths('ls-tree', '-rz', '--name-only', 'HEAD')
  if (!files) return { unavailable: true }
  const hits = paths(
    'grep',
    '--no-textconv',
    '-IlizF',
    ...terms.flatMap((t) => ['-e', t]),
    'HEAD',
    '--',
  )
  return {
    roots: [...new Set(files.map((p) => p.split('/')[0]))].slice(0, 24),
    filenameMatches: files
      .filter((p) => terms.some((t) => p.toLowerCase().includes(t.toLowerCase())))
      .slice(0, 24),
    contentMatches: hits?.slice(0, 24) ?? null,
  }
}
