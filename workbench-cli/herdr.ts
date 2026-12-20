import { existsSync } from 'node:fs'
import { delimiter, join, isAbsolute } from 'node:path'

// Resolve before changing into a checkout so a repository can't shadow the CLI.
export function executable(project: string) {
  if (process.env.WORKBENCH_HERDR === 'off') return null
  if (process.env.WORKBENCH_HERDR) {
    if (!isAbsolute(process.env.WORKBENCH_HERDR))
      throw Error('WORKBENCH_HERDR must be an absolute path or off')
    return process.env.WORKBENCH_HERDR
  }
  const filename = process.platform === 'win32' ? 'herdr.exe' : 'herdr'
  const dirs = (process.env.PATH || '').split(delimiter).filter(isAbsolute)
  dirs.push(join(project, '..', '.workbench', 'herdr'))
  return dirs.map((dir) => join(dir, filename)).find((file) => existsSync(file))
}
