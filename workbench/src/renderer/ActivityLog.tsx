import type { ActivityEntry, Item } from '../../../contracts.ts'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Terminal } from 'lucide-react'

const clock = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium', hourCycle: 'h23' })

export function ActivityLog({ item }: { item: Item }) {
  const [entries, setEntries] = useState<ActivityEntry[]>([])
  const [collapsed, collapse] = useState(false)
  const [failed, setFailed] = useState(false)
  const output = useRef<HTMLDivElement>(null)
  const follow = useRef(true)

  useEffect(() => {
    let active = true
    // A live entry can arrive while the history request is in flight.
    const merge = (incoming: ActivityEntry[]) =>
      setEntries((previous) => {
        const rows = new Map([...previous, ...incoming].map((row) => [row.seq, row]))
        return [...rows.values()].sort((a, b) => a.seq - b.seq).slice(-200)
      })
    const unsubscribe = window.workbench.onActivity((id, entry) => {
      if (id === item.id) merge([entry])
    })
    window.workbench
      .activity(item.id)
      .then((history) => {
        if (active) {
          merge(history)
          setFailed(false)
        }
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
      unsubscribe()
    }
  }, [item])

  useLayoutEffect(() => {
    if (follow.current && output.current) output.current.scrollTop = output.current.scrollHeight
  }, [entries, collapsed])

  const last = entries.at(-1)
  return (
    <section className="activity" aria-label="Orchestrator activity" data-collapsed={collapsed}>
      <button
        className="activity-bar"
        aria-expanded={!collapsed}
        aria-controls="activity-log"
        onClick={() => collapse(!collapsed)}
      >
        <Terminal />
        Activity log
        <span className="spacer" />
        {last && (
          <span className="ellipsis">{collapsed ? last.message : entries.length + ' events'}</span>
        )}
        {collapsed ? <ChevronUp /> : <ChevronDown />}
      </button>
      <div
        id="activity-log"
        role="log"
        aria-label="Orchestrator output"
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Allow keyboard scrolling through log history.
        tabIndex={0}
        ref={output}
        hidden={collapsed}
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 20
        }}
      >
        {failed && <div>Could not load activity history.</div>}
        {!failed && !last && <div>Run repository discovery to see activity here.</div>}
        {entries.map((row) => (
          <div className="activity-line" key={row.seq} data-kind={row.kind}>
            <time title={new Date(row.time).toLocaleString()}>{clock.format(row.time)}</time>
            <b>{row.kind}</b>
            <span>{row.message}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
