import { useEffect, useState, type CSSProperties } from 'react'
import type { Settings } from '../settings/settings'
import { THEMES, type ThemeId } from '../settings/themes'
import { clickSound } from '../settings/sound'
import { cx } from '../lib/cx'
import { Button } from '../components/Button'
import {
  ArrowLeftIcon,
  CheckIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  PaletteIcon,
  VolumeIcon,
  VolumeOffIcon,
} from '../components/Icons'
import { PieceIcon } from '../components/PieceIcon'

interface SettingsScreenProps {
  settings: Settings
  onChange: (next: Settings) => void
  onBack: () => void
}

function ToggleSwitch({
  checked,
  label,
  disabled = false,
  offText = 'Off',
  onChange,
}: {
  checked: boolean
  label: string
  disabled?: boolean
  offText?: string
  onChange: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        clickSound()
        onChange()
      }}
      className={cx(
        'group inline-flex shrink-0 cursor-pointer items-center gap-3 self-start rounded-full border px-3 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)] disabled:cursor-not-allowed disabled:opacity-45',
        checked
          ? 'border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-strong)] bg-[var(--surface-2)]',
      )}
    >
      <span
        className={cx(
          'text-xs font-bold uppercase tracking-[0.14em]',
          checked ? 'text-[var(--accent)]' : 'text-[var(--muted)]',
        )}
      >
        {checked ? 'On' : offText}
      </span>
      <span
        className={cx(
          'relative h-6 w-11 rounded-full transition-colors duration-200',
          checked ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]',
        )}
        aria-hidden="true"
      >
        <span
          className={cx(
            'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.35)] transition-transform duration-200',
            checked ? 'translate-x-[1.4rem]' : 'translate-x-0.5',
          )}
        />
      </span>
    </button>
  )
}

function VolumeSlider({
  value,
  disabled,
  onChange,
}: {
  value: number
  disabled: boolean
  onChange: (next: number) => void
}) {
  const percent = Math.round(value * 100)
  return (
    <div className={cx('transition-opacity', disabled && 'opacity-45')}>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="sound-volume" className="text-sm font-semibold text-[var(--text)]">
          Master volume
        </label>
        <span className="min-w-[3rem] rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 px-2 py-1 text-center font-mono text-xs font-semibold text-[var(--text)]">
          {percent}%
        </span>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <VolumeOffIcon className="h-4 w-4 shrink-0 text-[var(--muted)]" />
        <input
          id="sound-volume"
          type="range"
          min={0}
          max={100}
          step={1}
          value={percent}
          disabled={disabled}
          onChange={(event) => onChange(Number(event.target.value) / 100)}
          className="chess-range w-full cursor-pointer disabled:cursor-not-allowed"
          style={{ '--range-fill': `${percent}%` } as CSSProperties}
          aria-valuetext={`${percent} percent`}
        />
        <VolumeIcon className="h-4 w-4 shrink-0 text-[var(--muted)]" />
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[10px] text-[var(--muted)]">
        <span>Quiet</span>
        <span>Full</span>
      </div>
    </div>
  )
}

function ThemePreview({ themeId, compact = false }: { themeId: ThemeId; compact?: boolean }) {
  const theme = THEMES.find((item) => item.id === themeId) ?? THEMES[0]
  const [background, accent, light, dark] = theme.swatches
  const cells = Array.from({ length: 16 }, (_, index) => {
    const row = Math.floor(index / 4)
    const col = index % 4
    return (row + col) % 2 === 0 ? light : dark
  })

  return (
    <div
      className={cx('overflow-hidden rounded-xl border border-white/10', compact ? 'p-2' : 'p-2.5')}
      style={{ backgroundColor: background }}
      aria-hidden="true"
    >
      <div className="flex items-center gap-1.5 px-0.5 pb-1.5">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: accent }} />
        <span className="h-1 w-10 rounded-full opacity-70" style={{ backgroundColor: accent }} />
        <span className="ml-auto h-1.5 w-6 rounded-full opacity-25" style={{ backgroundColor: light }} />
      </div>
      <div className="grid grid-cols-4 overflow-hidden rounded-md">
        {cells.map((color, index) => (
          <span key={index} className="aspect-square" style={{ backgroundColor: color }} />
        ))}
      </div>
    </div>
  )
}

export function SettingsScreen({ settings, onChange, onBack }: SettingsScreenProps) {
  const [previewNote] = useState('Saved automatically on this device.')
  const fullscreenSupported =
    typeof document !== 'undefined' &&
    typeof document.documentElement.requestFullscreen === 'function' &&
    document.fullscreenEnabled !== false
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  )
  const [fullscreenError, setFullscreenError] = useState('')

  useEffect(() => {
    const sync = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', sync)
    sync()
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  const toggleFullscreen = async () => {
    if (!fullscreenSupported) return
    setFullscreenError('')
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
      setIsFullscreen(Boolean(document.fullscreenElement))
    } catch {
      setFullscreenError(
        'Your browser blocked fullscreen. Try again with a direct click, or allow fullscreen for this site.',
      )
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="mx-auto grid w-full max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-3 sm:px-6 sm:py-4">
        <div className="justify-self-start">
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeftIcon className="h-4 w-4" />
            Main menu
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
            Settings
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-14 pt-3 sm:px-6 sm:pt-5">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.26em] text-[var(--accent)]">
            <span className="h-px w-6 bg-[var(--accent)]" />
            Make it yours
          </span>
          <h1 className="mt-3 font-display text-4xl font-semibold leading-tight tracking-tight text-[var(--text)] sm:text-5xl">
            Settings
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--muted)] sm:text-[15px]">
            Just the essentials: how the game sounds, how it looks, and how it fills your screen.
          </p>
        </div>

        <div className="mt-8 space-y-4">
          <section className="rounded-[28px] border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] p-5 shadow-[0_28px_70px_-50px_rgba(0,0,0,0.9)] sm:p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[color-mix(in_srgb,var(--accent)_32%,transparent)] bg-[var(--accent-soft)] text-[var(--accent)]">
                  {settings.soundEnabled && settings.volume > 0 ? (
                    <VolumeIcon className="h-5 w-5" />
                  ) : (
                    <VolumeOffIcon className="h-5 w-5" />
                  )}
                </span>
                <div>
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-[var(--text)]">Sound Effects</h2>
                  <p className="mt-1 max-w-md text-sm leading-relaxed text-[var(--muted)]">
                    Tactile audio for button clicks, piece moves, captures, checks, castling and checkmate.
                  </p>
                </div>
              </div>

              <ToggleSwitch
                checked={settings.soundEnabled}
                label="Sound effects"
                onChange={() => onChange({ ...settings, soundEnabled: !settings.soundEnabled })}
              />
            </div>

            <div className="mt-5 border-t border-[var(--border)] pt-5">
              <VolumeSlider
                value={settings.volume}
                disabled={!settings.soundEnabled}
                onChange={(volume) => onChange({ ...settings, volume })}
              />
            </div>
          </section>

          <section className="rounded-[28px] border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] p-5 shadow-[0_28px_70px_-50px_rgba(0,0,0,0.9)] sm:p-6">
            <div className="flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)]">
                <PaletteIcon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-2xl font-semibold tracking-tight text-[var(--text)]">Theme Color</h2>
                <p className="mt-1 max-w-lg text-sm leading-relaxed text-[var(--muted)]">
                  Choose the palette for the interface and the board. Every theme is tuned for clear contrast.
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3" role="group" aria-label="Theme color">
              {THEMES.map((theme) => {
                const selected = settings.theme === theme.id
                return (
                  <button
                    key={theme.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      clickSound()
                      onChange({ ...settings, theme: theme.id })
                    }}
                    className={cx(
                      'group cursor-pointer rounded-2xl border p-2.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.985]',
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_14px_34px_-22px_var(--accent-glow)]'
                        : 'border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)]',
                    )}
                  >
                    <ThemePreview themeId={theme.id} compact />
                    <div className="mt-2.5 flex items-start justify-between gap-2 px-0.5">
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold leading-tight text-[var(--text)]">
                          {theme.name}
                        </div>
                        <div className="mt-0.5 text-[10px] leading-snug text-[var(--muted)]">{theme.mood}</div>
                      </div>
                      <span
                        className={cx(
                          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                            : 'border-[var(--border-strong)] text-transparent',
                        )}
                        aria-hidden="true"
                      >
                        <CheckIcon className="h-3 w-3" />
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/55 px-3.5 py-3">
              <div className="flex items-center gap-2.5">
                <ThemePreview themeId={settings.theme} compact />
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">
                    Current theme
                  </div>
                  <div className="text-sm font-semibold text-[var(--text)]">
                    {THEMES.find((theme) => theme.id === settings.theme)?.name}
                  </div>
                </div>
              </div>
              <span className="hidden text-[11px] text-[var(--muted)] sm:inline">{previewNote}</span>
            </div>
          </section>

          <section className="rounded-[28px] border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] p-5 shadow-[0_28px_70px_-50px_rgba(0,0,0,0.9)] sm:p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)]">
                  {isFullscreen ? <ExitFullscreenIcon className="h-5 w-5" /> : <FullscreenIcon className="h-5 w-5" />}
                </span>
                <div>
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-[var(--text)]">Fullscreen</h2>
                  <p className="mt-1 max-w-lg text-sm leading-relaxed text-[var(--muted)]">
                    {fullscreenSupported
                      ? 'Hide the browser bars and give the whole display to the game. Press Esc to leave fullscreen at any time.'
                      : 'Fullscreen is not available in this browser or window.'}
                  </p>
                </div>
              </div>

              <ToggleSwitch
                checked={isFullscreen}
                label="Fullscreen"
                disabled={!fullscreenSupported}
                offText={fullscreenSupported ? 'Off' : 'Unavailable'}
                onChange={() => void toggleFullscreen()}
              />
            </div>
            {fullscreenError && (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text)]"
              >
                {fullscreenError}
              </p>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
