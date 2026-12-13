const { existsSync } = require('node:fs')
const { delimiter, join, isAbsolute } = require('node:path')

// Resolve before changing into a checkout so a repository can't shadow the CLI.
function executable() {
  if (process.env.WORKBENCH_HERDR === 'off') return null
  if (process.env.WORKBENCH_HERDR) {
    if (!isAbsolute(process.env.WORKBENCH_HERDR)) throw Error('WORKBENCH_HERDR must be an absolute path or off')
    return process.env.WORKBENCH_HERDR
  }
  const filename = process.platform === 'win32' ? 'herdr.exe' : 'herdr'
  const dirs = (process.env.PATH || '').split(delimiter).filter(isAbsolute)
  dirs.push(join(__dirname, '..', '.workbench', 'herdr'))
  return dirs.map(dir => join(dir, filename)).find(file => existsSync(file))
}
module.exports = executable()
