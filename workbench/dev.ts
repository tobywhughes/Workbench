import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { resolve, sep } from 'node:path'
import { createRequire } from 'node:module'
import { buildElectron } from './build-electron.ts'
import { createServer } from 'vite'

// In Node, Electron exports the path to its executable.
const electron: string = createRequire(import.meta.url)('electron')
const hot = process.argv.includes('--hot')
const nonce = randomBytes(18).toString('base64')
const server = await createServer({
  server: { host: '127.0.0.1', hmr: hot },
  // Only the React refresh preamble needs an inline script in development.
  html: { cspNonce: nonce },
  plugins: [
    {
      name: 'workbench-dev-csp',
      transformIndexHtml(html) {
        return html.replace(
          "default-src 'self';",
          `default-src 'self'; script-src 'self' 'nonce-${nonce}';`,
        )
      },
    },
  ],
})
await server.listen()
const address = server.httpServer?.address()
if (!address || typeof address === 'string') throw Error('Vite did not bind a TCP port')
const port = String(address.port)
let child: ReturnType<typeof spawn>
let restartTimer: NodeJS.Timeout | undefined
let restarting = false
let stopping = false

function launch() {
  child = spawn(electron, ['.'], {
    env: { ...process.env, WORKBENCH_DEV_PORT: port },
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  })
  child.on('error', (error) => console.error(error))
  child.once('close', async (code) => {
    if (restarting && !stopping) {
      restarting = false
      return launch()
    }
    clearTimeout(restartTimer)
    process.stdin.setRawMode?.(false)
    process.stdin.destroy()
    process.exitCode = code ?? 0
    await server.close()
  })
  console.log(`Workbench ${hot ? '(hot reload)' : '(manual reload)'} · r to restart · q to quit`)
}

let building = false
async function restart() {
  if (building || restarting || stopping || !child.connected) return
  building = true
  try {
    await buildElectron()
    if (stopping || !child.connected) return
    restarting = true
    child.send('quit')
  } catch (error) {
    // Keep the working window alive until the next successful build.
    console.error(error)
  } finally {
    building = false
  }
}

function stop() {
  if (stopping) return
  stopping = true
  if (!restarting && child.connected) child.send('quit')
}

if (hot) {
  const directories = ['src/main', 'src/preload', 'src/workers'].map((dir) => resolve(dir))
  const files = ['eventide-flat.json', '../workbench-cli/herdr.ts'].map((file) => resolve(file))
  server.watcher.add([...directories, ...files])
  server.watcher.on('change', (file) => {
    const path = resolve(file)
    if (!files.includes(path) && !directories.some((dir) => path.startsWith(dir + sep))) return
    clearTimeout(restartTimer)
    restartTimer = setTimeout(restart, 150)
  })
}

await buildElectron()
launch()
process.stdin.setRawMode?.(true)
process.stdin.on('data', (data) => {
  const key = data.toString().trim().toLowerCase()
  if (key === 'r') void restart()
  if (key === 'q' || key === '\x03') stop()
})
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
