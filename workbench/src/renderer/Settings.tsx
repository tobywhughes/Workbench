import { useState } from 'react'
import {
  ArrowRight,
  FolderGit2,
  Image,
  Layers,
  Palette,
  Settings2,
  SquareTerminal,
  Workflow,
} from 'lucide-react'
import { ModelSettings } from './ModelSettings'
import { Providers } from './Providers'
import './settings.css'

const tabs = [
  ['General', Settings2],
  ['Providers', Layers],
  ['Orchestrator', Workflow],
  ['Renders', Image],
  ['Terminal', SquareTerminal],
] as const

export function Settings({
  herdr,
  catalog,
  initialTab = 'Providers',
}: {
  herdr: boolean
  catalog: () => void
  initialTab?: string
}) {
  const [tab, select] = useState(initialTab)
  return (
    <div className="settings">
      <nav aria-label="Settings">
        {tabs.map(([name, Icon]) => (
          <button
            key={name}
            className={tab === name ? 'active' : ''}
            aria-pressed={tab === name}
            onClick={() => select(name)}
          >
            <Icon />
            {name}
          </button>
        ))}
      </nav>
      {tab === 'Providers' ? (
        <Providers />
      ) : (
        <div className="settings-page">
          {tab === 'General' && (
            <>
              <div className="entry">
                <Palette />
                <strong className="grow">Theme</strong>
                <span>Eventide Flat</span>
              </div>
              <button onClick={catalog}>
                <FolderGit2 />
                Manage repositories <ArrowRight />
              </button>
            </>
          )}
          {tab === 'Terminal' && (
            <div className="entry">
              <SquareTerminal />
              <div>
                <strong>{herdr ? 'herdr available' : 'Using the local shell'}</strong>
                <small>
                  {herdr
                    ? 'Opening an item terminal launches its named session.'
                    : 'Install the herdr CLI on PATH and restart Workbench to enable persistent sessions.'}
                </small>
              </div>
            </div>
          )}
          {tab === 'Orchestrator' && <ModelSettings scope="orchestrator" />}
          {tab === 'Renders' && <ModelSettings scope="renders" />}
        </div>
      )}
    </div>
  )
}
