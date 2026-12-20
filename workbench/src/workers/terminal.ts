// Use the system Node runtime so the native PTY matches the npm install ABI.
import pty from 'node-pty'
const [session, cols, rows, herdr] = process.argv.slice(2)
const local = process.platform === 'win32' ? 'powershell.exe' : process.env.SHELL || '/bin/sh'

try {
  const term = pty.spawn(session ? herdr : local, session ? ['--session', session] : [], {
    name: 'xterm-256color',
    cols: Number(cols),
    rows: Number(rows),
    env: { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor' },
  })
  term.onData((data) => {
    if (process.connected) process.send?.({ data })
  })
  term.onExit(() => process.exit())
  process.on('message', (message: string | { cols: number; rows: number }) => {
    if (typeof message === 'string') term.write(message)
    else if (message.cols > 1 && message.rows > 0) term.resize(message.cols, message.rows)
  })
  process.on('disconnect', () => {
    term.kill()
    process.exit()
  })
} catch (error) {
  process.send?.({ error: error instanceof Error ? error.message : String(error) }, () =>
    process.exit(1),
  )
}
