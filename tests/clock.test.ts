import { describe, expect, it } from 'vitest'
import {
  applyMoveToClock,
  createClock,
  formatClock,
  freezeClock,
  remainingBoth,
  remainingFor,
} from '../src/game/clock'

describe('chess clock', () => {
  it('starts both sides on the full time with White to move', () => {
    const clock = createClock(300_000, 1_000)
    expect(clock).toEqual({ w: 300_000, b: 300_000, active: 'w', lastTick: 1_000 })
  })

  it('derives remaining time from timestamps without mutating the stored clock', () => {
    const clock = createClock(60_000, 0)
    expect(remainingFor(clock, 'w', 12_345)).toBe(47_655)
    expect(remainingFor(clock, 'b', 12_345)).toBe(60_000)
    expect(clock.w).toBe(60_000)
    expect(remainingBoth(clock, 5_000)).toEqual({ w: 55_000, b: 60_000 })
  })

  it('never reports negative remaining time', () => {
    const clock = createClock(1_000, 0)
    expect(remainingFor(clock, 'w', 10_000)).toBe(0)
  })

  it('deducts elapsed time, adds the increment, and hands over the clock', () => {
    const clock = createClock(300_000, 1_000)
    const result = applyMoveToClock(clock, 'w', 3_000, 2_000)
    expect(result.flagged).toBe(false)
    expect(result.clock).toEqual({ w: 300_000, b: 300_000, active: 'b', lastTick: 3_000 })

    const second = applyMoveToClock(result.clock, 'b', 13_000, 2_000)
    expect(second.flagged).toBe(false)
    expect(second.clock.w).toBe(300_000)
    expect(second.clock.b).toBe(292_000)
    expect(second.clock.active).toBe('w')
  })

  it('keeps working when increment is zero', () => {
    const clock = createClock(60_000, 0)
    const result = applyMoveToClock(clock, 'w', 4_500, 0)
    expect(result.flagged).toBe(false)
    expect(result.clock.w).toBe(55_500)
    expect(result.clock.active).toBe('b')
  })

  it('flags the mover when their time expires before the move completes', () => {
    const clock = createClock(10_000, 0)
    const result = applyMoveToClock(clock, 'w', 10_000, 5_000)
    expect(result.flagged).toBe(true)
    expect(result.clock.w).toBe(0)
    expect(result.clock.b).toBe(10_000)
    expect(result.clock.active).toBeNull()
  })

  it('does not add an increment when the player has already flagged', () => {
    const clock = { ...createClock(10_000, 0), active: 'b' as const }
    const result = applyMoveToClock(clock, 'b', 15_000, 3_000)
    expect(result.flagged).toBe(true)
    expect(result.clock.b).toBe(0)
    expect(result.clock.active).toBeNull()
  })

  it('never flags an untimed game no matter how long a move takes', () => {
    const untimed = createClock(Number.POSITIVE_INFINITY, 0)
    const result = applyMoveToClock(untimed, 'w', 86_400_000, 0)
    expect(result.flagged).toBe(false)
    expect(result.clock.active).toBe('b')
    expect(remainingFor(result.clock, 'w', 999_999_999)).toBe(Number.POSITIVE_INFINITY)
    const frozen = freezeClock(result.clock, 2_000_000)
    expect(frozen.active).toBeNull()
    expect(frozen.w).toBe(Number.POSITIVE_INFINITY)
  })

  it('freezes both clocks at their current values', () => {
    const clock = createClock(30_000, 0)
    const frozen = freezeClock(clock, 7_500)
    expect(frozen).toEqual({ w: 22_500, b: 30_000, active: null, lastTick: null })
    expect(remainingFor(frozen, 'w', 999_999)).toBe(22_500)
  })

  it('formats whole seconds by rounding up', () => {
    expect(formatClock(600_000)).toBe('10:00')
    expect(formatClock(90_000)).toBe('1:30')
    expect(formatClock(59_001)).toBe('1:00')
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(-5)).toBe('0:00')
  })

  it('formats tenths for low-time displays', () => {
    expect(formatClock(19_900, 'tenths')).toBe('0:19.9')
    expect(formatClock(20_000, 'tenths')).toBe('0:20.0')
    expect(formatClock(5_030, 'tenths')).toBe('0:05.1')
    expect(formatClock(0, 'tenths')).toBe('0:00.0')
  })
})
