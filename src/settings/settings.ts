import { getTheme, isThemeId, type ThemeId } from './themes'

export interface Settings {
  soundEnabled: boolean
  /** Master volume from 0 to 1. */
  volume: number
  theme: ThemeId
}

export const DEFAULT_SETTINGS: Settings = {
  soundEnabled: true,
  volume: 0.7,
  theme: 'emerald',
}

export const SETTINGS_STORAGE_KEY = 'offline-chess:settings:v1'

export function sanitizeSettings(value: unknown): Settings {
  if (!value || typeof value !== 'object') return { ...DEFAULT_SETTINGS }
  const candidate = value as Partial<Record<keyof Settings, unknown>>

  const theme =
    typeof candidate.theme === 'string' && isThemeId(candidate.theme) ? candidate.theme : DEFAULT_SETTINGS.theme
  const soundEnabled =
    typeof candidate.soundEnabled === 'boolean' ? candidate.soundEnabled : DEFAULT_SETTINGS.soundEnabled
  const volume =
    typeof candidate.volume === 'number' && Number.isFinite(candidate.volume)
      ? Math.min(1, Math.max(0, candidate.volume))
      : DEFAULT_SETTINGS.volume

  return { soundEnabled, volume, theme }
}

export function loadSettings(): Settings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    return sanitizeSettings(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(settings: Settings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Storage can be unavailable in private mode. The in-memory settings still work.
  }
}

export function applyTheme(themeId: ThemeId): void {
  const theme = getTheme(themeId)
  document.documentElement.dataset.theme = theme.id
  document.documentElement.style.colorScheme = 'dark'
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) meta.content = theme.metaColor
}
