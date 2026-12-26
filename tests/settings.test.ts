import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  applyTheme,
  loadSettings,
  sanitizeSettings,
  saveSettings,
} from '../src/settings/settings'
import { THEMES, getTheme, isThemeId } from '../src/settings/themes'

afterEach(() => {
  vi.unstubAllGlobals()
})

function createMemoryStorage() {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, String(value))
    },
    removeItem: (key: string) => {
      data.delete(key)
    },
  }
}

describe('sanitizeSettings', () => {
  it('returns defaults for missing or non-object values', () => {
    for (const value of [undefined, null, 'settings', 42, []]) {
      expect(sanitizeSettings(value)).toEqual(DEFAULT_SETTINGS)
    }
    expect(DEFAULT_SETTINGS).toEqual({ soundEnabled: true, volume: 0.7, theme: 'emerald' })
  })

  it('keeps valid stored settings intact', () => {
    const stored = { soundEnabled: false, volume: 0.25, theme: 'ocean' }
    expect(sanitizeSettings(stored)).toEqual(stored)
  })

  it('clamps volume into the 0..1 range and rejects non-finite numbers', () => {
    expect(sanitizeSettings({ volume: 2.5 }).volume).toBe(1)
    expect(sanitizeSettings({ volume: -3 }).volume).toBe(0)
    expect(sanitizeSettings({ volume: Number.NaN }).volume).toBe(DEFAULT_SETTINGS.volume)
    expect(sanitizeSettings({ volume: Number.POSITIVE_INFINITY }).volume).toBe(DEFAULT_SETTINGS.volume)
    expect(sanitizeSettings({ volume: '0.3' }).volume).toBe(DEFAULT_SETTINGS.volume)
  })

  it('falls back per field for unknown themes and non-boolean switches', () => {
    expect(sanitizeSettings({ theme: 'neon', soundEnabled: 'yes', volume: 0.4 })).toEqual({
      soundEnabled: true,
      volume: 0.4,
      theme: 'emerald',
    })
  })

  it('does not mutate the input or share default state', () => {
    const first = sanitizeSettings(null)
    first.volume = 0
    first.theme = 'ocean'
    expect(DEFAULT_SETTINGS).toEqual({ soundEnabled: true, volume: 0.7, theme: 'emerald' })
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS)
  })
})

describe('loadSettings / saveSettings', () => {
  it('round-trips settings through localStorage', () => {
    const localStorage = createMemoryStorage()
    vi.stubGlobal('window', { localStorage })

    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
    const next = { soundEnabled: false, volume: 0.35, theme: 'amber' as const }
    saveSettings(next)
    expect(localStorage.data.get(SETTINGS_STORAGE_KEY)).toBe(JSON.stringify(next))
    expect(loadSettings()).toEqual(next)
  })

  it('recovers from corrupted JSON and out-of-range values', () => {
    const localStorage = createMemoryStorage()
    vi.stubGlobal('window', { localStorage })

    localStorage.data.set(SETTINGS_STORAGE_KEY, '{not-json')
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)

    localStorage.data.set(SETTINGS_STORAGE_KEY, JSON.stringify({ soundEnabled: false, volume: 9, theme: 'rosewood' }))
    expect(loadSettings()).toEqual({ soundEnabled: false, volume: 1, theme: 'rosewood' })
  })

  it('does not throw when storage is unavailable', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => {
          throw new Error('blocked')
        },
        setItem: () => {
          throw new Error('quota')
        },
      },
    })

    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
    expect(() => saveSettings(DEFAULT_SETTINGS)).not.toThrow()
  })
})

describe('themes', () => {
  it('exposes exactly the six supported themes with unique ids and valid colors', () => {
    expect(THEMES.map((theme) => theme.id)).toEqual(['emerald', 'ocean', 'royal', 'rosewood', 'amber', 'graphite'])
    expect(new Set(THEMES.map((theme) => theme.id)).size).toBe(6)
    for (const theme of THEMES) {
      expect(isThemeId(theme.id)).toBe(true)
      expect(theme.metaColor).toMatch(/^#[0-9a-f]{6}$/)
      expect(theme.swatches).toHaveLength(4)
      for (const swatch of theme.swatches) expect(swatch).toMatch(/^#[0-9a-f]{6}$/)
      expect(getTheme(theme.id)).toBe(theme)
    }
    expect(isThemeId('neon')).toBe(false)
    expect(getTheme('neon')).toBe(THEMES[0])
  })

  it('applyTheme updates the root data-theme, color scheme and theme-color meta tag', () => {
    const dataset: Record<string, string> = {}
    const style: Record<string, string> = {}
    const meta = { content: '#000000' }
    const querySelector = vi.fn((selector: string) => (selector === 'meta[name="theme-color"]' ? meta : null))
    vi.stubGlobal('document', { documentElement: { dataset, style }, querySelector })

    applyTheme('graphite')
    expect(dataset.theme).toBe('graphite')
    expect(style.colorScheme).toBe('dark')
    expect(meta.content).toBe('#0c0f14')
    expect(querySelector).toHaveBeenCalledWith('meta[name="theme-color"]')

    applyTheme('not-a-theme' as never)
    expect(dataset.theme).toBe('emerald')
    expect(meta.content).toBe('#08130f')
  })

  it('applyTheme tolerates a missing meta tag', () => {
    const dataset: Record<string, string> = {}
    vi.stubGlobal('document', {
      documentElement: { dataset, style: {} },
      querySelector: () => null,
    })

    expect(() => applyTheme('rosewood')).not.toThrow()
    expect(dataset.theme).toBe('rosewood')
  })
})
