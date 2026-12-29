import { useCallback, useEffect, useState } from 'react'
import { getStockfish } from '../game/engine'
import {
  BOT_THINK_OPTIONS,
  DIFFICULTY_LEVELS,
  formatThinkTime,
  getLevel,
  isDifficultyId,
  type DifficultyId,
} from '../game/levels'
import { clampTimeControl, DEFAULT_TIME_CONTROL } from '../game/timeControls'
import type { GameConfig, GameMode, SideChoice, TimeControl } from '../game/types'
import { cx } from '../lib/cx'
import { clickSound } from '../settings/sound'
import { Button } from '../components/Button'
import {
  AlertIcon,
  ArrowLeftIcon,
  ChevronRightIcon,
  CpuIcon,
  PlayIcon,
  SparkIcon,
  SwordsIcon,
  UsersIcon,
} from '../components/Icons'
import { PieceIcon } from '../components/PieceIcon'
import { TimeControlPicker } from '../components/TimeControlPicker'

const engine = getStockfish()

export interface StartOptions {
  mode: GameMode
  difficulty: DifficultyId | null
  sideChoice: SideChoice
  timeControl: TimeControl
  botThinkMs: number | null
}

interface PlaySetupProps {
  seed: GameConfig | null
  onStart: (options: StartOptions) => void
  onExitToMenu: () => void
}

type EngineLoadState = 'loading' | 'ready' | 'error'

export function PlaySetup({ seed, onStart, onExitToMenu }: PlaySetupProps) {
  const [mode, setMode] = useState<GameMode | null>(seed?.mode ?? null)
  const [difficulty, setDifficulty] = useState<DifficultyId>(() =>
    seed?.difficulty && isDifficultyId(seed.difficulty) ? seed.difficulty : 'intermediate-1',
  )
  const [sideChoice, setSideChoice] = useState<SideChoice>(seed?.sideChoice ?? 'w')
  const [timeControl, setTimeControl] = useState<TimeControl>(() =>
    seed ? { ...seed.timeControl } : { ...DEFAULT_TIME_CONTROL },
  )
  const [botThinkMs, setBotThinkMs] = useState<number | null>(() => seed?.botThinkMs ?? null)
  const [engineState, setEngineState] = useState<EngineLoadState>(() => (engine.isReady ? 'ready' : 'loading'))
  const [engineError, setEngineError] = useState('')

  const loadEngine = useCallback(() => {
    setEngineState('loading')
    setEngineError('')
    engine
      .preload()
      .then(() => setEngineState('ready'))
      .catch((error: unknown) => {
        setEngineState('error')
        setEngineError(error instanceof Error ? error.message : 'The chess engine could not be started.')
      })
  }, [])

  useEffect(() => {
    if (engine.isReady) return
    let cancelled = false
    engine
      .preload()
      .then(() => {
        if (!cancelled) setEngineState('ready')
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setEngineState('error')
        setEngineError(error instanceof Error ? error.message : 'The chess engine could not be started.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const selectedLevel = getLevel(difficulty)
  const selectedIndex = DIFFICULTY_LEVELS.findIndex((level) => level.id === difficulty)

  const handleBack = () => {
    if (mode !== null) setMode(null)
    else onExitToMenu()
  }

  const handleStart = () => {
    if (mode === null) return
    if (mode === 'single' && engineState !== 'ready') return
    onStart({
      mode,
      difficulty: mode === 'single' ? difficulty : null,
      sideChoice: mode === 'single' ? sideChoice : 'w',
      timeControl: clampTimeControl(timeControl),
      botThinkMs: mode === 'single' ? botThinkMs : null,
    })
  }

  const chooseMode = (nextMode: GameMode) => {
    clickSound()
    setMode(nextMode)
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="mx-auto grid w-full max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-3 sm:px-6 sm:py-4">
        <div className="justify-self-start">
          <Button variant="ghost" size="sm" onClick={handleBack}>
            <ArrowLeftIcon className="h-4 w-4" />
            {mode === null ? 'Main menu' : 'Back'}
          </Button>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.24em] text-[var(--muted)] sm:text-[11px]">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            <PieceIcon color="w" type="n" className="h-5.5 w-5.5" />
          </span>
          <span className="hidden sm:inline">Offline Chess</span>
        </div>
        <div className="flex items-center justify-end">
          <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">
            {mode === null ? 'Play' : 'Setup'}
          </span>
        </div>
      </header>

      {mode === null && (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 pb-12 pt-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-[var(--accent)]">New game</span>
            <h1 className="mt-3 font-display text-4xl font-semibold leading-[1.08] tracking-tight text-[var(--text)] sm:text-5xl">
              How would you like to play?
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-[var(--muted)]">
              Face the engine on your own or share the board with a friend. No accounts, no internet, no distractions.
            </p>
          </div>

          <div className="mt-9 grid gap-4 md:grid-cols-2">
            <button
              type="button"
              onClick={() => chooseMode('single')}
              className="group relative cursor-pointer overflow-hidden rounded-[28px] border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_90%,transparent)] p-6 text-left shadow-[0_30px_70px_-45px_rgba(0,0,0,0.9)] transition-all duration-200 hover:-translate-y-1 hover:border-[color-mix(in_srgb,var(--accent)_55%,transparent)] hover:shadow-[0_36px_80px_-40px_var(--accent-glow)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:p-7"
            >
              <div
                className="pointer-events-none absolute -right-14 -top-16 h-52 w-52 rounded-full opacity-25 blur-3xl transition-opacity duration-300 group-hover:opacity-45"
                style={{ background: 'var(--accent)' }}
              />
              <div className="relative flex items-start justify-between">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[color-mix(in_srgb,var(--accent)_32%,transparent)] bg-[var(--accent-soft)] text-[var(--accent)]">
                  <SwordsIcon className="h-7 w-7" />
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg)]/50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Solo
                </span>
              </div>
              <h2 className="relative mt-6 font-display text-3xl font-semibold tracking-tight text-[var(--text)]">
                Single Player
              </h2>
              <p className="relative mt-2 max-w-sm text-sm leading-relaxed text-[var(--muted)]">
                Challenge Stockfish across eleven distinct levels, from a first game to the full, unrestricted engine.
              </p>
              <div className="relative mt-5 flex items-end gap-1.5" aria-hidden="true">
                {DIFFICULTY_LEVELS.map((level, index) => (
                  <span
                    key={level.id}
                    className="block w-2.5 rounded-sm bg-[var(--accent)]"
                    style={{ height: `${8 + index * 2.1}px`, opacity: 0.3 + index * 0.065 }}
                  />
                ))}
                <span className="ml-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">
                  11 skill levels
                </span>
              </div>
              <div className="relative mt-6 flex items-center justify-between border-t border-[var(--border)] pt-4">
                <span className="text-sm font-semibold text-[var(--accent)]">Choose your opponent</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)] transition-all duration-200 group-hover:border-[var(--accent)] group-hover:bg-[var(--accent)] group-hover:text-[var(--accent-contrast)]">
                  <ChevronRightIcon className="h-4 w-4" />
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => chooseMode('local')}
              className="group relative cursor-pointer overflow-hidden rounded-[28px] border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_90%,transparent)] p-6 text-left shadow-[0_30px_70px_-45px_rgba(0,0,0,0.9)] transition-all duration-200 hover:-translate-y-1 hover:border-[color-mix(in_srgb,var(--accent)_55%,transparent)] hover:shadow-[0_36px_80px_-40px_var(--accent-glow)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:p-7"
            >
              <div
                className="pointer-events-none absolute -right-14 -top-16 h-52 w-52 rounded-full opacity-15 blur-3xl transition-opacity duration-300 group-hover:opacity-30"
                style={{ background: 'var(--board-dark)' }}
              />
              <div className="relative flex items-start justify-between">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)]">
                  <UsersIcon className="h-7 w-7" />
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg)]/50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
                  Local
                </span>
              </div>
              <h2 className="relative mt-6 font-display text-3xl font-semibold tracking-tight text-[var(--text)]">
                Local Multiplayer
              </h2>
              <p className="relative mt-2 max-w-sm text-sm leading-relaxed text-[var(--muted)]">
                Two players, one board. Pass the device back and forth and set a clock, or play with no timer.
              </p>
              <div className="relative mt-5 flex items-center" aria-hidden="true">
                <PieceIcon color="w" type="k" className="h-11 w-11 -rotate-6 drop-shadow-[0_5px_6px_rgba(0,0,0,0.35)]" />
                <PieceIcon
                  color="b"
                  type="k"
                  className="-ml-2 h-11 w-11 rotate-6 drop-shadow-[0_5px_6px_rgba(0,0,0,0.35)]"
                />
                <span className="ml-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">
                  White vs Black
                </span>
              </div>
              <div className="relative mt-6 flex items-center justify-between border-t border-[var(--border)] pt-4">
                <span className="text-sm font-semibold text-[var(--accent)]">Set the clock</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)] transition-all duration-200 group-hover:border-[var(--accent)] group-hover:bg-[var(--accent)] group-hover:text-[var(--accent-contrast)]">
                  <ChevronRightIcon className="h-4 w-4" />
                </span>
              </div>
            </button>
          </div>

          <p className="mt-8 text-center text-xs text-[var(--muted)]">
            Everything runs on this device. No network connection is needed after installation.
          </p>
        </main>
      )}

      {mode === 'single' && (
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-12 pt-2 sm:px-6">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.26em] text-[var(--accent)]">
              <CpuIcon className="h-4 w-4" />
              Single Player
            </span>
            <h1 className="mt-2.5 font-display text-4xl font-semibold leading-tight tracking-tight text-[var(--text)] sm:text-[42px]">
              Choose your opponent.
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--muted)] sm:text-[15px]">
              Every level has its own strength and playing style. Pick your side and the pace of the game.
            </p>
          </div>

          <div className="mt-7 grid gap-4 lg:grid-cols-[minmax(0,1.32fr)_minmax(0,0.9fr)] lg:items-start">
            <section className="rounded-3xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] p-4 shadow-[0_26px_70px_-48px_rgba(0,0,0,0.9)] sm:p-5 lg:col-start-1 lg:row-start-1">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--muted)]">Step 01</div>
                  <h2 className="mt-0.5 font-display text-2xl font-semibold tracking-tight text-[var(--text)]">
                    Opponent
                  </h2>
                </div>
                <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] text-[var(--muted)]">
                  11 levels
                </span>
              </div>

              <div className="mt-4 grid gap-1.5 sm:grid-cols-2" role="group" aria-label="Opponent difficulty">
                {DIFFICULTY_LEVELS.map((level, index) => {
                  const selected = difficulty === level.id
                  return (
                    <button
                      key={level.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        clickSound()
                        setDifficulty(level.id)
                      }}
                      className={cx(
                        'flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.99]',
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_8px_20px_-16px_var(--accent-glow)]'
                          : 'border-transparent bg-[var(--surface-2)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]',
                      )}
                    >
                      <span
                        className={cx(
                          'w-5 shrink-0 font-mono text-[10px] font-bold',
                          selected ? 'text-[var(--accent)]' : 'text-[var(--muted)]',
                        )}
                      >
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={cx(
                            'block truncate text-[13px] font-semibold leading-tight',
                            selected ? 'text-[var(--text)]' : 'text-[var(--text)]/90',
                          )}
                        >
                          {level.name}
                        </span>
                        <span className="mt-0.5 block truncate text-[10px] text-[var(--muted)]">{level.strength}</span>
                      </span>
                      <span
                        className={cx(
                          'h-2 w-2 shrink-0 rounded-full transition-colors',
                          selected ? 'bg-[var(--accent)]' : 'bg-transparent',
                        )}
                        aria-hidden="true"
                      />
                    </button>
                  )
                })}
              </div>

              <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/55 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--muted)]">
                      Scouting report
                    </div>
                    <div className="mt-1 font-display text-2xl font-semibold leading-tight text-[var(--text)]">
                      {selectedLevel.name}
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--accent)_28%,transparent)] bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--accent)]">
                    <SparkIcon className="h-3 w-3" />
                    {selectedLevel.strength}
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--muted)]">{selectedLevel.description}</p>
                <div className="mt-4">
                  <div className="flex items-center gap-1">
                    {DIFFICULTY_LEVELS.map((level, index) => (
                      <span
                        key={level.id}
                        className={cx(
                          'h-1.5 flex-1 rounded-full transition-colors',
                          index <= selectedIndex ? 'bg-[var(--accent)]' : 'bg-[var(--surface-3)]',
                        )}
                        style={index <= selectedIndex ? { opacity: 0.38 + index * 0.062 } : undefined}
                      />
                    ))}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
                    <span>First steps</span>
                    <span>
                      Level {selectedIndex + 1} of {DIFFICULTY_LEVELS.length}
                    </span>
                    <span>Maximum</span>
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] p-4 sm:p-5 lg:col-start-2 lg:row-start-1">
              <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--muted)]">Step 02</div>
                <h2 className="mt-0.5 font-display text-2xl font-semibold tracking-tight text-[var(--text)]">Your side</h2>

                <div className="mt-3.5 grid grid-cols-3 gap-2" role="group" aria-label="Choose your side">
                  {(
                    [
                      { id: 'w', label: 'White', helper: 'Move first' },
                      { id: 'b', label: 'Black', helper: 'Move second' },
                      { id: 'random', label: 'Random', helper: 'Coin flip' },
                    ] as Array<{ id: SideChoice; label: string; helper: string }>
                  ).map((option) => {
                    const selected = sideChoice === option.id
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          clickSound()
                          setSideChoice(option.id)
                        }}
                        className={cx(
                          'group flex cursor-pointer flex-col items-center gap-1 rounded-2xl border px-2 py-3 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.98]',
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_10px_26px_-18px_var(--accent-glow)]'
                            : 'border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]',
                        )}
                      >
                        <span className="flex h-10 w-10 items-center justify-center">
                          {option.id === 'w' ? (
                            <PieceIcon color="w" type="k" className="h-10 w-10" />
                          ) : option.id === 'b' ? (
                            <PieceIcon color="b" type="k" className="h-10 w-10" />
                          ) : (
                            <span className="flex items-center">
                              <PieceIcon color="w" type="k" className="h-8 w-8 -rotate-12" />
                              <PieceIcon color="b" type="k" className="-ml-2 h-8 w-8 rotate-12" />
                            </span>
                          )}
                        </span>
                        <span
                          className={cx(
                            'text-[13px] font-semibold leading-tight',
                            selected ? 'text-[var(--text)]' : 'text-[var(--text)]/90',
                          )}
                        >
                          {option.label}
                        </span>
                        <span className="text-[10px] text-[var(--muted)]">{option.helper}</span>
                      </button>
                    )
                  })}
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[var(--muted)]">
                  {sideChoice === 'w' && 'You move first with your pieces at the bottom.'}
                  {sideChoice === 'b' && 'Stockfish opens, with your pieces at the bottom.'}
                  {sideChoice === 'random' && 'Your side is chosen when the game starts and always sits at the bottom.'}
                </p>
              </section>

              <section className="rounded-3xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] p-4 sm:p-5 lg:col-start-2 lg:row-start-2">
                <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--muted)]">Step 03</div>
                <h2 className="mt-0.5 font-display text-2xl font-semibold tracking-tight text-[var(--text)]">
                  Bot thinking time
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
                  Cap how long Stockfish may think per move. With little clock left it speeds up automatically: 75% at
                  3:00 down to 1:00, then 25% under 1:00.
                </p>
                <div
                  className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-7"
                  role="group"
                  aria-label="Bot thinking time"
                >
                  {BOT_THINK_OPTIONS.map((option) => {
                    const selected = botThinkMs === option.value
                    return (
                      <button
                        key={option.label}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          clickSound()
                          setBotThinkMs(option.value)
                        }}
                        className={cx(
                          'cursor-pointer rounded-xl border px-1 py-2 text-center text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.98]',
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)] shadow-[0_8px_20px_-16px_var(--accent-glow)]'
                            : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]',
                        )}
                      >
                        {option.label}
                      </button>
                    )
                  })}
                </div>
                <p className="mt-2.5 text-[11px] leading-relaxed text-[var(--muted)]">
                  {botThinkMs === null
                    ? `Default uses ${selectedLevel.name}'s built-in pace, up to ${formatThinkTime(selectedLevel.profile.maxThinkMs)} per move.`
                    : `Stockfish may think for up to ${formatThinkTime(botThinkMs)} per move.`}
                </p>
              </section>

              <section className="rounded-3xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] p-4 sm:p-5 lg:col-start-2 lg:row-start-3">
                <div className="mb-3 text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--muted)]">Step 04</div>
                <TimeControlPicker value={timeControl} onChange={setTimeControl} />
              </section>

            <section className="rounded-3xl border border-[var(--border-strong)] bg-[var(--surface)] p-4 sm:p-5 lg:col-start-1 lg:row-start-2">
              <EngineStatus
                state={engineState}
                message={engineError}
                onRetry={loadEngine}
              />
              <Button
                variant="primary"
                size="xl"
                fullWidth
                className="mt-3"
                disabled={engineState !== 'ready'}
                onClick={handleStart}
              >
                <PlayIcon className="h-5 w-5" />
                Start game
              </Button>
              <p className="mt-2.5 text-center text-[11px] text-[var(--muted)]">
                {timeControl.untimed
                  ? 'No timer — take as long as you like.'
                  : 'Clocks start as soon as the board appears.'}
              </p>
            </section>
          </div>
        </main>
      )}

      {mode === 'local' && (
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 pb-12 pt-3 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-[10px] font-bold uppercase tracking-[0.26em] text-[var(--accent)]">
              Local Multiplayer
            </span>
            <h1 className="mt-2.5 font-display text-4xl font-semibold leading-tight tracking-tight text-[var(--text)] sm:text-[42px]">
              One board. Two players.
            </h1>
          </div>

          <div className="relative mt-7 overflow-hidden rounded-[28px] border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_90%,transparent)] p-5 shadow-[0_30px_80px_-50px_rgba(0,0,0,0.95)] sm:p-6">
            <div className="pointer-events-none absolute -right-16 -top-20 flex -rotate-6 items-center opacity-[0.08]" aria-hidden="true">
              <PieceIcon color="w" type="k" className="h-56 w-56" />
              <PieceIcon color="b" type="k" className="-ml-12 h-56 w-56" />
            </div>

            <div className="relative flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-2)]">
                <UsersIcon className="h-5.5 w-5.5 text-[var(--accent)]" />
              </span>
              <div>
                <h2 className="font-display text-2xl font-semibold tracking-tight text-[var(--text)]">Match clock</h2>
                <p className="text-xs text-[var(--muted)]">Choose a preset, tune every minute, or play with no timer.</p>
              </div>
            </div>

            <div className="relative mt-5">
              <TimeControlPicker value={timeControl} onChange={setTimeControl} />
            </div>
          </div>

          <div className="mt-4 rounded-3xl border border-[var(--border-strong)] bg-[var(--surface)] p-4 sm:p-5">
            <div className="mb-3 grid grid-cols-3 gap-2 text-center">
              {[
                ['White', 'Moves first'],
                ['Black', 'Moves second'],
                ['Board', 'Flips each move'],
              ].map(([title, hint]) => (
                <div key={title} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)]/50 px-2 py-2.5">
                  <div className="text-xs font-semibold text-[var(--text)]">{title}</div>
                  <div className="mt-0.5 text-[10px] text-[var(--muted)]">{hint}</div>
                </div>
              ))}
            </div>
            <Button variant="primary" size="xl" fullWidth onClick={handleStart}>
              <PlayIcon className="h-5 w-5" />
              Start game
            </Button>
          </div>
        </main>
      )}
    </div>
  )
}

function EngineStatus({
  state,
  message,
  onRetry,
}: {
  state: EngineLoadState
  message: string
  onRetry: () => void
}) {
  if (state === 'ready') {
    return (
      <div className="flex items-center gap-2.5 rounded-2xl border border-[color-mix(in_srgb,var(--accent)_26%,transparent)] bg-[var(--accent-soft)] px-3.5 py-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)]">
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
            <path d="m5 12.5 4.3 4.3L19 6.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <div>
          <div className="text-xs font-semibold text-[var(--text)]">Stockfish is ready</div>
          <div className="text-[11px] text-[var(--muted)]">All 11 levels work offline.</div>
        </div>
      </div>
    )
  }

  if (state === 'error') {
    return (
      <div className="rounded-2xl border border-[color-mix(in_srgb,var(--danger)_38%,transparent)] bg-[color-mix(in_srgb,var(--danger)_9%,transparent)] px-3.5 py-3">
        <div className="flex items-start gap-2.5">
          <AlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[var(--text)]">Stockfish could not start</div>
            <div className="mt-0.5 text-[11px] leading-relaxed text-[var(--muted)]">
              {message || 'Check that the engine files are present and reload the app.'}
            </div>
          </div>
        </div>
        <Button variant="secondary" size="sm" fullWidth className="mt-2.5" onClick={onRetry}>
          Try again
        </Button>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3">
      <span className="spinner h-4 w-4 shrink-0 rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" aria-hidden="true" />
      <div>
        <div className="text-xs font-semibold text-[var(--text)]">Preparing Stockfish…</div>
        <div className="text-[11px] text-[var(--muted)]">This only takes a moment.</div>
      </div>
    </div>
  )
}
