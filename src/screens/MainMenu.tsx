import type { PieceSymbol } from 'chess.js'
import type { Color } from '../game/types'
import type { UpdateState } from '../pwa'
import { Button } from '../components/Button'
import {
  CheckIcon,
  ChevronRightIcon,
  CpuIcon,
  ExitIcon,
  PlayIcon,
  RefreshIcon,
  SettingsIcon,
  SparkIcon,
} from '../components/Icons'
import { PieceIcon } from '../components/PieceIcon'

interface MainMenuProps {
  onPlay: () => void
  onSettings: () => void
  onExit: () => void
  updateState: UpdateState
  onUpdate: () => void
}

interface ArtPiece {
  color: Color
  type: PieceSymbol
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const

const ART_PIECES: Record<string, ArtPiece> = {
  g1: { color: 'w', type: 'k' },
  f1: { color: 'w', type: 'r' },
  c4: { color: 'w', type: 'b' },
  d4: { color: 'w', type: 'q' },
  e5: { color: 'w', type: 'n' },
  a2: { color: 'w', type: 'p' },
  b2: { color: 'w', type: 'p' },
  f2: { color: 'w', type: 'p' },
  g2: { color: 'w', type: 'p' },
  h2: { color: 'w', type: 'p' },
  g8: { color: 'b', type: 'k' },
  b6: { color: 'b', type: 'q' },
  c5: { color: 'b', type: 'b' },
  f6: { color: 'b', type: 'n' },
  a7: { color: 'b', type: 'p' },
  b7: { color: 'b', type: 'p' },
  c7: { color: 'b', type: 'p' },
  d6: { color: 'b', type: 'p' },
  f7: { color: 'b', type: 'p' },
  g7: { color: 'b', type: 'p' },
  h7: { color: 'b', type: 'p' },
}

function HeroBoard() {
  const cells = []
  for (let rank = 8; rank >= 1; rank -= 1) {
    for (let fileIndex = 0; fileIndex < 8; fileIndex += 1) {
      const file = FILES[fileIndex]
      const square = `${file}${rank}`
      const light = (fileIndex + (8 - rank)) % 2 === 0
      const piece = ART_PIECES[square]
      const highlighted = square === 'e5' || square === 'f6'

      cells.push(
        <div
          key={square}
          className="hero-square relative flex items-center justify-center"
          style={{ backgroundColor: light ? 'var(--board-light)' : 'var(--board-dark)' }}
        >
          {highlighted && (
            <span
              className="pointer-events-none absolute inset-0"
              style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 34%, transparent)' }}
            />
          )}
          {square === 'e5' && (
            <span className="pointer-events-none absolute inset-0 shadow-[inset_0_0_0_3px_var(--accent)]" />
          )}
          {piece && (
            <PieceIcon
              color={piece.color}
              type={piece.type}
              className="relative z-10 h-[88%] w-[88%] drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)]"
            />
          )}
        </div>,
      )
    }
  }
  return <div className="grid aspect-square w-full grid-cols-8 overflow-hidden rounded-[18px]">{cells}</div>
}

export function MainMenu({ onPlay, onSettings, onExit, updateState, onUpdate }: MainMenuProps) {
  return (
    <div className="app-shell menu-stage relative flex min-h-dvh flex-col overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute -left-44 -top-52 h-[620px] w-[620px] rounded-full opacity-30 blur-[140px]"
          style={{ background: 'var(--accent)' }}
        />
        <div
          className="absolute -bottom-64 -right-32 h-[680px] w-[680px] rounded-full opacity-25 blur-[150px]"
          style={{ background: 'var(--board-dark)' }}
        />
        <div className="menu-checker absolute inset-0 opacity-[0.04]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-10%,rgba(255,255,255,0.06),transparent_55%)]" />
      </div>

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center px-5 pt-6 sm:px-8 sm:pt-8">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--accent-soft)] shadow-[0_10px_28px_-14px_var(--accent-glow)]">
            <PieceIcon color="w" type="n" className="h-6.5 w-6.5" />
          </span>
          <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-[var(--muted)]">Offline Chess</span>
        </div>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-5 pb-10 pt-8 sm:px-8 lg:grid-cols-[1.04fr_0.96fr] lg:gap-10 lg:pb-14 lg:pt-6">
        <section>
          <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.26em] text-[var(--accent)] sm:text-[11px]">
            <span className="h-px w-7 bg-[var(--accent)]" />
            The timeless game, fully offline
          </div>

          <h1 className="mt-5 font-display text-[clamp(4rem,15vw,7rem)] font-semibold leading-[0.83] tracking-[-0.045em] lg:text-[clamp(4.75rem,9.2vw,7.5rem)]">
            <span className="block text-[var(--text)]">Offline</span>
            <span className="title-gradient block italic">Chess</span>
          </h1>

          <p className="mt-7 max-w-[30rem] text-[15px] leading-relaxed text-[var(--muted)] sm:text-base">
            A quiet board for focused play. Challenge Stockfish or share the screen with a friend — no account, no
            connection, no distractions.
          </p>

          <nav className="mt-8 flex w-full max-w-[21rem] flex-col gap-3" aria-label="Main menu">
            {updateState.available && (
              <Button
                variant="accent"
                size="xl"
                fullWidth
                disabled={updateState.applying}
                className="group justify-start text-[17px]"
                onClick={onUpdate}
              >
                <RefreshIcon
                  className={
                    updateState.applying
                      ? 'h-5 w-5 animate-spin text-[var(--accent)] motion-reduce:animate-none'
                      : 'h-5 w-5 text-[var(--accent)]'
                  }
                />
                <span>{updateState.applying ? 'Updating…' : 'Update available'}</span>
                <ChevronRightIcon
                  className="ml-auto h-4.5 w-4.5 text-[var(--accent)] opacity-60 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Button>
            )}
            <Button variant="primary" size="xl" fullWidth className="group justify-start text-[17px]" onClick={onPlay}>
              <PlayIcon className="h-5 w-5" />
              <span>Play</span>
              <ChevronRightIcon
                className="ml-auto h-4.5 w-4.5 opacity-60 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Button>
            <Button
              variant="secondary"
              size="xl"
              fullWidth
              className="group justify-start text-[17px] backdrop-blur-sm"
              onClick={onSettings}
            >
              <SettingsIcon className="h-5 w-5" />
              <span>Settings</span>
              <ChevronRightIcon
                className="ml-auto h-4.5 w-4.5 opacity-40 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Button>
            <Button
              variant="surface"
              size="xl"
              fullWidth
              className="group justify-start bg-transparent text-[17px] text-[var(--muted)] backdrop-blur-sm hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              onClick={onExit}
            >
              <ExitIcon className="h-5 w-5" />
              <span>Exit</span>
              <ChevronRightIcon
                className="ml-auto h-4.5 w-4.5 opacity-30 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Button>
          </nav>

          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-medium text-[var(--muted)]">
            <span className="inline-flex items-center gap-1.5">
              <CheckIcon className="h-3.5 w-3.5 text-[var(--accent)]" />
              Installable app
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckIcon className="h-3.5 w-3.5 text-[var(--accent)]" />
              11 opponents
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckIcon className="h-3.5 w-3.5 text-[var(--accent)]" />
              Local multiplayer
            </span>
          </div>
        </section>

        <section className="hidden flex-col items-center justify-center gap-4 lg:flex" aria-hidden="true">
          <div className="menu-hero relative w-full max-w-[428px]">
            <div
              className="absolute -inset-8 -z-10 rounded-[48px] opacity-45 blur-3xl"
              style={{ background: 'radial-gradient(circle at 55% 40%, var(--accent), transparent 66%)' }}
            />

            <div className="menu-hero-card relative rounded-[34px] border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-[0_50px_110px_-45px_rgba(0,0,0,0.95)]">
              <div className="flex items-center justify-between px-1 pb-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                    <SparkIcon className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--muted)]">
                    The board awaits
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--border-strong)]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--border-strong)]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                </div>
              </div>

              <div className="rounded-[22px] border border-[var(--border)] bg-[var(--board-frame)] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                <HeroBoard />
              </div>

              <div className="mt-4 flex items-center justify-between gap-3 px-1">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)]">
                    <PieceIcon color="w" type="n" className="h-5.5 w-5.5" />
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-[var(--text)]">Your move</div>
                    <div className="text-[10px] text-[var(--muted)]">White · 10 + 0</div>
                  </div>
                </div>
                <div className="rounded-xl border border-[color-mix(in_srgb,var(--accent)_32%,transparent)] bg-[var(--accent-soft)] px-3 py-2 font-mono text-sm font-semibold text-[var(--accent)]">
                  10:00
                </div>
              </div>
            </div>
          </div>

          <div className="grid w-full max-w-[428px] grid-cols-2 gap-3">
            <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-strong)] bg-[color-mix(in_srgb,var(--surface)_90%,transparent)] px-3.5 py-3 shadow-[0_24px_50px_-30px_rgba(0,0,0,0.85)] backdrop-blur-md">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <CpuIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold leading-tight text-[var(--text)]">11 opponents</div>
                <div className="mt-0.5 text-[10px] leading-snug text-[var(--muted)]">Beginner to maximum</div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-strong)] bg-[color-mix(in_srgb,var(--surface)_90%,transparent)] px-3.5 py-3 shadow-[0_24px_50px_-30px_rgba(0,0,0,0.85)] backdrop-blur-md">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)]">
                <CheckIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold leading-tight text-[var(--text)]">Nothing to download</div>
                <div className="mt-0.5 text-[10px] leading-snug text-[var(--muted)]">Plays without a signal</div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 pb-6 text-[10px] font-medium uppercase tracking-[0.18em] text-[var(--muted)] opacity-80 sm:px-8">
        <span>Built for quiet play</span>
        <span className="hidden sm:inline">No account · No ads · No internet</span>
      </footer>
    </div>
  )
}
