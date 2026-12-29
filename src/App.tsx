import { useCallback, useEffect, useRef, useState } from 'react'
import { GameScreen } from './screens/GameScreen'
import { MainMenu } from './screens/MainMenu'
import { PlaySetup, type StartOptions } from './screens/PlaySetup'
import { SettingsScreen } from './screens/SettingsScreen'
import { WebsiteLanding } from './screens/WebsiteLanding'
import { applyTheme, loadSettings, saveSettings, type Settings } from './settings/settings'
import { installAudioUnlock, sound } from './settings/sound'
import type { GameConfig } from './game/types'
import {
  applyWaitingUpdate,
  getUpdateState,
  isStandaloneDisplay,
  subscribeToUpdate,
  type UpdateState,
} from './pwa'
import { ExitIcon } from './components/Icons'

type Screen = 'menu' | 'play' | 'game' | 'settings'

interface AppProps {
  initialSettings?: Settings
}

function App({ initialSettings }: AppProps) {
  // A browser tab gets the minimal website page (description + Install app).
  // The installed, standalone app launches straight into the main menu.
  const [standalone] = useState(() => isStandaloneDisplay())
  const [screen, setScreen] = useState<Screen>('menu')
  const [settings, setSettings] = useState<Settings>(() => initialSettings ?? loadSettings())
  const [gameConfig, setGameConfig] = useState<GameConfig | null>(null)
  const [setupSeed, setSetupSeed] = useState<GameConfig | null>(null)
  const [exitNotice, setExitNotice] = useState(false)
  const [updateState, setUpdateState] = useState<UpdateState>(() => getUpdateState())
  const nextGameId = useRef(1)
  const exitTimer = useRef<number | null>(null)

  // Apply and persist settings whenever they change.
  useEffect(() => {
    applyTheme(settings.theme)
    sound.configure({ enabled: settings.soundEnabled, volume: settings.volume })
    saveSettings(settings)
  }, [settings])

  // Unlock audio on the first interaction (browser autoplay policy).
  useEffect(() => installAudioUnlock(), [])

  // Updates are manual: the button only appears when a new version is waiting,
  // and clicking it is the only thing that reloads the page.
  useEffect(() => subscribeToUpdate(setUpdateState), [])
  const handleUpdate = useCallback(() => {
    applyWaitingUpdate()
  }, [])

  useEffect(
    () => () => {
      if (exitTimer.current !== null) window.clearTimeout(exitTimer.current)
    },
    [],
  )

  const goToMenu = useCallback(() => {
    setGameConfig(null)
    setSetupSeed(null)
    setScreen('menu')
  }, [])

  const handlePlay = useCallback(() => {
    setSetupSeed(null)
    setScreen('play')
  }, [])

  const handleSettings = useCallback(() => {
    setScreen('settings')
  }, [])

  const handleExit = useCallback(() => {
    // Browsers only allow scripts to close script-opened windows or installed standalone apps.
    window.close()
    setExitNotice(true)
    if (exitTimer.current !== null) window.clearTimeout(exitTimer.current)
    exitTimer.current = window.setTimeout(() => setExitNotice(false), 7000)
  }, [])

  const handleStart = useCallback((options: StartOptions) => {
    const humanColor =
      options.mode === 'single'
        ? options.sideChoice === 'random'
          ? Math.random() < 0.5
            ? 'w'
            : 'b'
          : options.sideChoice
        : 'w'

    const config: GameConfig = {
      id: nextGameId.current++,
      mode: options.mode,
      difficulty: options.mode === 'single' ? options.difficulty : null,
      humanColor,
      sideChoice: options.sideChoice,
      timeControl: options.timeControl,
      botThinkMs: options.mode === 'single' ? options.botThinkMs : null,
    }

    setSetupSeed(null)
    setGameConfig(config)
    setScreen('game')
  }, [])

  const handleRematch = useCallback(() => {
    setGameConfig((current) => (current ? { ...current, id: nextGameId.current++ } : current))
  }, [])

  const handleChangeSetup = useCallback(() => {
    if (gameConfig) {
      setSetupSeed({ ...gameConfig })
      setGameConfig(null)
      setScreen('play')
    }
  }, [gameConfig])

  if (!standalone) {
    return <WebsiteLanding updateState={updateState} onUpdate={handleUpdate} />
  }

  return (
    <>
      {screen === 'menu' && (
        <MainMenu
          onPlay={handlePlay}
          onSettings={handleSettings}
          onExit={handleExit}
          updateState={updateState}
          onUpdate={handleUpdate}
        />
      )}

      {screen === 'play' && (
        <PlaySetup
          key={setupSeed?.id ?? 'fresh'}
          seed={setupSeed}
          onStart={handleStart}
          onExitToMenu={goToMenu}
        />
      )}

      {screen === 'settings' && (
        <SettingsScreen settings={settings} onChange={setSettings} onBack={goToMenu} />
      )}

      {screen === 'game' && gameConfig && (
        <GameScreen
          key={gameConfig.id}
          config={gameConfig}
          onRematch={handleRematch}
          onChangeSetup={handleChangeSetup}
          onExitToMenu={goToMenu}
        />
      )}

      {exitNotice && (
        <div
          role="status"
          aria-live="polite"
          className="exit-toast fixed bottom-6 left-1/2 z-[70] flex w-[min(92vw,430px)] -translate-x-1/2 items-start gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-3.5 text-[var(--text)] shadow-[0_28px_70px_-25px_rgba(0,0,0,0.85)]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <ExitIcon className="h-4 w-4" />
          </span>
          <div>
            <div className="text-sm font-semibold">Your browser blocked automatic closing</div>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--muted)]">
              This is normal in a browser tab. Close the tab or window yourself, or install the app for a true Exit
              button.
            </p>
          </div>
        </div>
      )}
    </>
  )
}

export default App
