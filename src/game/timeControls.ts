import type { TimeControl } from './types'

export interface TimePreset extends TimeControl {
  id: string
  name: string
  category: 'Bullet' | 'Blitz' | 'Rapid' | 'Classical'
}

export const TIME_PRESETS: TimePreset[] = [
  { id: '1+0', name: '1 + 0', minutes: 1, incrementSeconds: 0, category: 'Bullet' },
  { id: '3+0', name: '3 + 0', minutes: 3, incrementSeconds: 0, category: 'Blitz' },
  { id: '3+2', name: '3 + 2', minutes: 3, incrementSeconds: 2, category: 'Blitz' },
  { id: '5+0', name: '5 + 0', minutes: 5, incrementSeconds: 0, category: 'Blitz' },
  { id: '5+3', name: '5 + 3', minutes: 5, incrementSeconds: 3, category: 'Blitz' },
  { id: '10+0', name: '10 + 0', minutes: 10, incrementSeconds: 0, category: 'Rapid' },
  { id: '10+5', name: '10 + 5', minutes: 10, incrementSeconds: 5, category: 'Rapid' },
  { id: '15+10', name: '15 + 10', minutes: 15, incrementSeconds: 10, category: 'Rapid' },
  { id: '30+0', name: '30 + 0', minutes: 30, incrementSeconds: 0, category: 'Classical' },
]

export const DEFAULT_TIME_CONTROL: TimeControl = { minutes: 10, incrementSeconds: 0 }

export const CUSTOM_MINUTES = { min: 1, max: 90 }
export const CUSTOM_INCREMENT = { min: 0, max: 60 }

export function timeControlKey(time: TimeControl): string {
  return `${time.minutes}+${time.incrementSeconds}`
}

export function clampTimeControl(time: TimeControl): TimeControl {
  const minutes = Number.isFinite(time.minutes) ? Math.round(time.minutes) : DEFAULT_TIME_CONTROL.minutes
  const incrementSeconds = Number.isFinite(time.incrementSeconds)
    ? Math.round(time.incrementSeconds)
    : DEFAULT_TIME_CONTROL.incrementSeconds

  return {
    minutes: Math.min(CUSTOM_MINUTES.max, Math.max(CUSTOM_MINUTES.min, minutes)),
    incrementSeconds: Math.min(CUSTOM_INCREMENT.max, Math.max(CUSTOM_INCREMENT.min, incrementSeconds)),
  }
}

export function describeTimeControl(time: TimeControl): string {
  return `${time.minutes} min + ${time.incrementSeconds} sec increment`
}
