import type { Color } from './types'

export interface ChessClock {
  /** Remaining milliseconds for each side while the clock is stopped or ticking. */
  w: number
  b: number
  /** Side whose clock is currently running, or null when frozen. */
  active: Color | null
  /** Timestamp at which the active side's stored remaining time was recorded. */
  lastTick: number | null
}

export function createClock(initialMs: number, now: number): ChessClock {
  return { w: initialMs, b: initialMs, active: 'w', lastTick: now }
}

export function remainingFor(clock: ChessClock, color: Color, now: number): number {
  const base = clock[color]
  if (clock.active !== color || clock.lastTick === null) return base
  return Math.max(0, base - Math.max(0, now - clock.lastTick))
}

export function remainingBoth(clock: ChessClock, now: number): Record<Color, number> {
  return {
    w: remainingFor(clock, 'w', now),
    b: remainingFor(clock, 'b', now),
  }
}

export interface MoveClockResult {
  clock: ChessClock
  flagged: boolean
}

/**
 * Deducts elapsed time from the side that just moved, adds the increment,
 * and hands the clock to the opponent.
 */
export function applyMoveToClock(
  clock: ChessClock,
  mover: Color,
  now: number,
  incrementMs: number,
): MoveClockResult {
  if (clock.active !== mover || clock.lastTick === null) {
    return { clock, flagged: false }
  }

  const elapsed = Math.max(0, now - clock.lastTick)
  const beforeIncrement = clock[mover] - elapsed

  if (beforeIncrement <= 0) {
    const frozen = freezeClock(clock, now)
    return { clock: { ...frozen, [mover]: 0 }, flagged: true }
  }

  const next: ChessClock = {
    ...clock,
    [mover]: beforeIncrement + Math.max(0, incrementMs),
    active: mover === 'w' ? 'b' : 'w',
    lastTick: now,
  }

  return { clock: next, flagged: false }
}

/** Stops the clock at its current remaining values. */
export function freezeClock(clock: ChessClock, now: number): ChessClock {
  const remaining = remainingBoth(clock, now)
  return { w: remaining.w, b: remaining.b, active: null, lastTick: null }
}

export function formatClock(ms: number, precision: 'tenths' | 'seconds' = 'seconds'): string {
  const safe = Math.max(0, ms)

  if (precision === 'tenths') {
    const tenths = Math.ceil(safe / 100)
    const minutes = Math.floor(tenths / 600)
    const seconds = Math.floor((tenths % 600) / 10)
    const decimal = tenths % 10
    return `${minutes}:${String(seconds).padStart(2, '0')}.${decimal}`
  }

  const totalSeconds = Math.ceil(safe / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}
