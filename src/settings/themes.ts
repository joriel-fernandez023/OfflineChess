export interface ThemeDefinition {
  id: ThemeId
  name: string
  mood: string
  /** Swatches used by the theme picker: background, accent, light square, dark square. */
  swatches: [string, string, string, string]
  metaColor: string
}

export const THEME_IDS = ['emerald', 'ocean', 'royal', 'rosewood', 'amber', 'graphite'] as const
export type ThemeId = (typeof THEME_IDS)[number]

export const THEMES: ThemeDefinition[] = [
  {
    id: 'emerald',
    name: 'Emerald Club',
    mood: 'Deep green, warm ivory',
    swatches: ['#08130f', '#46b889', '#f0e4cc', '#6f9a7c'],
    metaColor: '#08130f',
  },
  {
    id: 'ocean',
    name: 'Ocean Blue',
    mood: 'Cool navy, clear sky',
    swatches: ['#08111f', '#58a9f5', '#e8edf5', '#6288b3'],
    metaColor: '#08111f',
  },
  {
    id: 'royal',
    name: 'Royal Violet',
    mood: 'Velvet plum, soft gold',
    swatches: ['#120d1f', '#a98bff', '#efe6dc', '#8574b3'],
    metaColor: '#120d1f',
  },
  {
    id: 'rosewood',
    name: 'Rosewood',
    mood: 'Warm rose, antique cream',
    swatches: ['#180c10', '#ed7b93', '#f2dfd0', '#a4666d'],
    metaColor: '#180c10',
  },
  {
    id: 'amber',
    name: 'Amber Hall',
    mood: 'Dark oak, candle gold',
    swatches: ['#130e08', '#e6a846', '#f4e7c8', '#a27a4e'],
    metaColor: '#130e08',
  },
  {
    id: 'graphite',
    name: 'Graphite',
    mood: 'Mono steel, crisp white',
    swatches: ['#0c0f14', '#c9d4e3', '#e8ebef', '#7c899b'],
    metaColor: '#0c0f14',
  },
]

export function getTheme(id: string): ThemeDefinition {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0]
}

export function isThemeId(value: string): value is ThemeId {
  return (THEME_IDS as readonly string[]).includes(value)
}
