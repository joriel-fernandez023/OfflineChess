import { useEffect, useState } from 'react'
import type { PieceSymbol } from 'chess.js'
import { formatClock, remainingFor, type ChessClock } from '../game/clock'
import type { Color } from '../game/types'
import { cx } from '../lib/cx'
import { CpuIcon, UserIcon } from './Icons'
import { PIECE_VALUES } from '../lib/pieces'
import { PieceIcon } from './PieceIcon'

interface PlayerBarProps {
  side: Color
  name: string
  subtitle: string
  avatar: 'user' | 'cpu' | 'king'
  clock: ChessClock
  active: boolean
  captured: PieceSymbol[]
  materialAdvantage: number
  thinking?: boolean
  isEngine?: boolean
  /** When true, no clock runs; the clock box shows "No timer" instead of digits. */
  untimed?: boolean
}

function useClockDisplay(clock: ChessClock, side: Color, untimed: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  const isActive = clock.active === side

  useEffect(() => {
    if (!isActive || untimed) return
    const id = window.setInterval(() => setNow(Date.now()), 100)
    return () => window.clearInterval(id)
  }, [isActive, clock.lastTick, untimed])

  return untimed ? 0 : remainingFor(clock, side, isActive ? now : 0)
}

export function PlayerBar({
  side,
  name,
  subtitle,
  avatar,
  clock,
  active,
  captured,
  materialAdvantage,
  thinking = false,
  isEngine = false,
  untimed = false,
}: PlayerBarProps) {
  const remaining = useClockDisplay(clock, side, untimed)
  const lowTime = !untimed && active && remaining < 20000
  const precision = remaining < 20000 ? 'tenths' : 'seconds'
  const sortedCaptured = [...captured].sort((a, b) => PIECE_VALUES[b] - PIECE_VALUES[a])

  return (
    <div
      className={cx(
        'flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 transition-colors duration-200 sm:px-4',
        active
          ? 'border-[color-mix(in_srgb,var(--accent)_52%,transparent)] bg-[var(--surface-2)] shadow-[0_12px_32px_-22px_var(--accent-glow)]'
          : 'border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_78%,transparent)]',
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          className={cx(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-colors',
            active
              ? 'border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border)] bg-[var(--surface-3)] text-[var(--muted)]',
          )}
        >
          {avatar === 'cpu' ? (
            <CpuIcon className="h-5.5 w-5.5" />
          ) : avatar === 'king' ? (
            <PieceIcon color={side} type="k" className="h-8 w-8" />
          ) : (
            <UserIcon className="h-5.5 w-5.5" />
          )}
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-[15px] font-semibold leading-tight text-[var(--text)]">{name}</span>
            {isEngine && (
              <span className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.15em] text-[var(--muted)]">
                Engine
              </span>
            )}
            {active && (
              <span className="relative flex h-1.5 w-1.5 shrink-0" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--accent)] opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              </span>
            )}
          </div>
          <div className="truncate text-xs text-[var(--muted)]">{subtitle}</div>
          <div className="mt-1 flex min-h-4 items-center gap-1">
            {sortedCaptured.map((piece, index) => (
              <PieceIcon
                key={`${piece}-${index}`}
                color={side === 'w' ? 'b' : 'w'}
                type={piece}
                className="-ml-0.5 h-4 w-4 first:ml-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]"
              />
            ))}
            {materialAdvantage > 0 && (
              <span className="ml-1 text-[11px] font-semibold text-[var(--accent)]">+{materialAdvantage}</span>
            )}
          </div>
        </div>
      </div>

      <div
        className={cx(
          'flex min-w-[112px] shrink-0 flex-col items-center rounded-xl border px-2.5 py-2 transition-colors sm:min-w-[126px] sm:px-3',
          active
            ? lowTime
              ? 'border-[color-mix(in_srgb,var(--danger)_55%,transparent)] bg-[color-mix(in_srgb,var(--danger)_13%,var(--surface))]'
              : 'border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--bg)]'
            : 'border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_65%,transparent)]',
        )}
        aria-label={`${side === 'w' ? 'White' : 'Black'} clock`}
      >
        {untimed ? (
          <span
            className={cx(
              'font-mono text-[15px] font-semibold leading-none tracking-tight sm:text-base',
              active ? 'text-[var(--text)]' : 'text-[var(--muted)]',
            )}
          >
            No timer
          </span>
        ) : (
          <span
            className={cx(
              'font-mono text-[22px] font-semibold leading-none tracking-tight tabular-nums sm:text-2xl',
              active ? (lowTime ? 'text-[var(--danger)]' : 'text-[var(--text)]') : 'text-[var(--muted)]',
            )}
          >
            {formatClock(remaining, precision)}
          </span>
        )}
        <span className="mt-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">
          {active ? (thinking ? 'Thinking' : 'To move') : 'Waiting'}
        </span>
      </div>
    </div>
  )
}
