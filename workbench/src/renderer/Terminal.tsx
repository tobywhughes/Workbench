import type { Item, TerminalInfo } from '../../../contracts.ts'
import { useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { RefreshCw, X } from 'lucide-react'
import '@xterm/xterm/css/xterm.css'
import palette from '../../eventide-flat.json'

const api = window.workbench
export function Console({
  item,
  visible,
  close,
}: {
  item?: Item
  visible: boolean
  close: () => void
}) {
  const id = item?.id ?? ''
  const container = useRef<HTMLDivElement>(null)
  const [info, setInfo] = useState<TerminalInfo>()
  const [restart, setRestart] = useState(0)
  const [repo, setRepo] = useState('')
  const [ended, setEnded] = useState(false)
  function reconnect(target: string) {
    setRepo(target)
    setEnded(false)
    setInfo(undefined)
    setRestart((n) => n + 1)
  }
  useEffect(() => {
    const host = container.current!
    const term = new Terminal({
      cursorBlink: true,
      fontFamily: 'Cascadia Mono, Consolas, monospace',
      fontSize: 14,
      theme: {
        background: palette.crust,
        foreground: palette.text,
        cursor: palette.accent,
        cursorAccent: palette.ink,
        selectionBackground: palette.edge,
        black: palette.mantle,
        red: palette.error,
        green: palette.secondary,
        yellow: palette.detail,
        blue: '#a5b9ff',
        magenta: palette.lavender,
        cyan: '#91d7e3',
        white: palette.text,
        brightBlack: palette.muted,
        brightRed: '#ffb0bc',
        brightGreen: '#aff0d6',
        brightYellow: palette.warning,
        brightBlue: '#c4d1ff',
        brightMagenta: '#e6cbff',
        brightCyan: '#b0eef7',
        brightWhite: palette.paper,
      },
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(host)
    fit.fit()
    let active = true
    const unsubscribe = api.listen((key, message) => {
      if (key !== id) return
      if (message.data) term.write(message.data)
      if (message.error) term.writeln(message.error)
      if (message.exit) setEnded(true)
    })
    term.onData((data) => api.input(id, data))
    term.onResize((size) => api.input(id, size))
    const observer = new ResizeObserver(() => {
      if (host.clientWidth) {
        fit.fit()
        term.focus()
      }
    })
    observer.observe(host)
    api
      .terminal(id, repo, term.cols, term.rows)
      .then((result) => {
        if (active) setInfo(result)
      })
      .catch((error) => {
        if (active) {
          term.writeln(error.message)
          setEnded(true)
        }
      })
    return () => {
      active = false
      unsubscribe()
      observer.disconnect()
      term.dispose()
      api.close(id)
    }
  }, [id, repo, restart])
  return (
    <section className="console" hidden={!visible}>
      <div className="tools">
        <span className="dot" data-off={ended} />
        {ended
          ? 'Disconnected'
          : !info
            ? 'Connecting…'
            : info.session
              ? 'herdr · ' + info.session
              : 'Local shell'}
        <span className="ellipsis muted" title={info?.cwd}>
          {info?.cwd}
        </span>
        <div className="spacer" />
        {!!item?.trees.length && (
          <select
            aria-label="Terminal target"
            value={repo}
            onChange={(e) => reconnect(e.target.value)}
          >
            <option value="">Item session</option>
            {item.trees.map((t) => (
              <option key={t.id} value={t.id}>
                Local · {t.name}
              </option>
            ))}
          </select>
        )}
        <button title="Reconnect terminal" onClick={() => reconnect(repo)}>
          <RefreshCw />
        </button>
        <button title="Close terminal" onClick={close}>
          <X />
        </button>
      </div>
      <div className="screen" ref={container} />
    </section>
  )
}
