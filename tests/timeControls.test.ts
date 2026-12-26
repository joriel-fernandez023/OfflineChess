import { describe, expect, it } from 'vitest'
import {
  CUSTOM_INCREMENT,
  CUSTOM_MINUTES,
  DEFAULT_TIME_CONTROL,
  TIME_PRESETS,
  clampTimeControl,
  describeTimeControl,
  timeControlKey,
} from '../src/game/timeControls'

describe('time controls', () => {
  it('offers the planned presets with unique keys', () => {
    expect(TIME_PRESETS.map((preset) => preset.id)).toEqual([
      '1+0',
      '3+0',
      '3+2',
      '5+0',
      '5+3',
      '10+0',
      '10+5',
      '15+10',
      '30+0',
    ])
    expect(new Set(TIME_PRESETS.map((preset) => preset.id)).size).toBe(TIME_PRESETS.length)
    expect(DEFAULT_TIME_CONTROL).toEqual({ minutes: 10, incrementSeconds: 0 })
  })

  it('builds a stable key from minutes and increment', () => {
    expect(timeControlKey({ minutes: 5, incrementSeconds: 3 })).toBe('5+3')
    expect(timeControlKey({ minutes: 7, incrementSeconds: 12 })).toBe('7+12')
  })

  it('clamps custom values to the allowed ranges', () => {
    expect(clampTimeControl({ minutes: 0, incrementSeconds: -4 })).toEqual({
      minutes: CUSTOM_MINUTES.min,
      incrementSeconds: CUSTOM_INCREMENT.min,
    })
    expect(clampTimeControl({ minutes: 500, incrementSeconds: 500 })).toEqual({
      minutes: CUSTOM_MINUTES.max,
      incrementSeconds: CUSTOM_INCREMENT.max,
    })
    expect(clampTimeControl({ minutes: 12.4, incrementSeconds: 2.6 })).toEqual({
      minutes: 12,
      incrementSeconds: 3,
    })
  })

  it('falls back to defaults for non-finite values', () => {
    expect(clampTimeControl({ minutes: Number.NaN, incrementSeconds: Number.POSITIVE_INFINITY })).toEqual(
      DEFAULT_TIME_CONTROL,
    )
  })

  it('describes a time control in plain language', () => {
    expect(describeTimeControl({ minutes: 3, incrementSeconds: 2 })).toBe('3 min + 2 sec increment')
  })
})
