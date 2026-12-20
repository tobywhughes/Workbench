import { createRoot } from 'react-dom/client'
import { App } from './App'
import palette from '../../eventide-flat.json'
import './style.css'

for (const [key, value] of Object.entries(palette)) {
  document.documentElement.style.setProperty('--' + key, value)
}
createRoot(document.getElementById('root')!).render(<App />)
