import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyTheme, loadSettings } from './settings/settings'
import { sound } from './settings/sound'
import { initPwa } from './pwa'

const initialSettings = loadSettings()
applyTheme(initialSettings.theme)
sound.configure({ enabled: initialSettings.soundEnabled, volume: initialSettings.volume })
initPwa()

createRoot(document.getElementById('root')!).render(<App initialSettings={initialSettings} />)
