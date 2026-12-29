export const DIFFICULTY_IDS = [
  'beginner',
  'average',
  'intermediate-1',
  'intermediate-2',
  'advance-1',
  'advance-2',
  'expert',
  'master',
  'grandmaster',
  'super-grandmaster',
  'modern',
] as const

export type DifficultyId = (typeof DIFFICULTY_IDS)[number]

export interface EngineProfile {
  /** Stockfish "Skill Level" option (0–20). */
  skill: number
  /** Target Elo passed through UCI_LimitStrength / UCI_Elo, or null to disable it. */
  elo: number | null
  /** Search depth ceiling. Null means unrestricted. */
  depth: number | null
  /** MultiPV count. Values above 1 let weak levels choose among candidates. */
  multiPv: number
  /** Relative likelihood of selecting each candidate, ordered best to worst. */
  weights: number[]
  /** Longest the engine may think on a normal clock. */
  maxThinkMs: number
  /** Stockfish is asked for exactly this depth on the weakest tiers. */
  fixedDepth: boolean
}

export interface DifficultyLevel {
  id: DifficultyId
  name: string
  /** Short description of how this opponent plays. */
  description: string
  strength: string
  profile: EngineProfile
}

export const DIFFICULTY_LEVELS: DifficultyLevel[] = [
  {
    id: 'beginner',
    name: 'Beginner',
    description: 'Just learning the board. Sees one move ahead and often misses threats.',
    strength: 'First steps',
    profile: {
      skill: 0,
      elo: null,
      depth: 1,
      multiPv: 4,
      weights: [0.4, 0.3, 0.2, 0.1],
      maxThinkMs: 150,
      fixedDepth: true,
    },
  },
  {
    id: 'average',
    name: 'Average',
    description: 'Knows basic captures and simple mates, but overlooks tactics.',
    strength: 'Casual',
    profile: {
      skill: 1,
      elo: null,
      depth: 2,
      multiPv: 4,
      weights: [0.55, 0.25, 0.15, 0.05],
      maxThinkMs: 200,
      fixedDepth: true,
    },
  },
  {
    id: 'intermediate-1',
    name: 'Intermediate I',
    description: 'Solid casual play with short tactical combinations.',
    strength: 'Improving',
    profile: {
      skill: 3,
      elo: null,
      depth: 3,
      multiPv: 3,
      weights: [0.65, 0.25, 0.1],
      maxThinkMs: 300,
      fixedDepth: true,
    },
  },
  {
    id: 'intermediate-2',
    name: 'Intermediate II',
    description: 'Club-level calculation with a controlled rating ceiling.',
    strength: 'Club player',
    profile: {
      skill: 20,
      elo: 1400,
      depth: 4,
      multiPv: 1,
      weights: [1],
      maxThinkMs: 500,
      fixedDepth: false,
    },
  },
  {
    id: 'advance-1',
    name: 'Advance I',
    description: 'Punishes loose pieces and builds short-term plans.',
    strength: 'Tournament hopeful',
    profile: {
      skill: 20,
      elo: 1550,
      depth: 6,
      multiPv: 1,
      weights: [1],
      maxThinkMs: 700,
      fixedDepth: false,
    },
  },
  {
    id: 'advance-2',
    name: 'Advance II',
    description: 'Strong tactical player with deeper calculation.',
    strength: 'Tournament player',
    profile: {
      skill: 20,
      elo: 1700,
      depth: 8,
      multiPv: 1,
      weights: [1],
      maxThinkMs: 900,
      fixedDepth: false,
    },
  },
  {
    id: 'expert',
    name: 'Expert',
    description: 'Very accurate tactically and rarely gives away material.',
    strength: 'Expert',
    profile: {
      skill: 20,
      elo: 1900,
      depth: 10,
      multiPv: 1,
      weights: [1],
      maxThinkMs: 1200,
      fixedDepth: false,
    },
  },
  {
    id: 'master',
    name: 'Master',
    description: 'Deep calculation with near-flawless technique.',
    strength: 'Master',
    profile: {
      skill: 20,
      elo: 2100,
      depth: 12,
      multiPv: 1,
      weights: [1],
      maxThinkMs: 1500,
      fixedDepth: false,
    },
  },
  {
    id: 'grandmaster',
    name: 'Grandmaster',
    description: 'Elite calculation and relentless positional play.',
    strength: 'Grandmaster',
    profile: {
      skill: 20,
      elo: 2300,
      depth: 16,
      multiPv: 1,
      weights: [1],
      maxThinkMs: 2000,
      fixedDepth: false,
    },
  },
  {
    id: 'super-grandmaster',
    name: 'Super Grandmaster',
    description: 'World-class strength with deep, precise search.',
    strength: 'World class',
    profile: {
      skill: 20,
      elo: 2550,
      depth: 20,
      multiPv: 1,
      weights: [1],
      maxThinkMs: 2500,
      fixedDepth: false,
    },
  },
  {
    id: 'modern',
    name: 'Modern Chess Engine',
    description: 'Unrestricted, maximum-strength Stockfish. No mercy.',
    strength: 'Maximum',
    profile: {
      skill: 20,
      elo: null,
      depth: null,
      multiPv: 1,
      weights: [1],
      maxThinkMs: 2800,
      fixedDepth: false,
    },
  },
]

const LEVEL_MAP = new Map(DIFFICULTY_LEVELS.map((level) => [level.id, level]))

export function getLevel(id: string): DifficultyLevel {
  return LEVEL_MAP.get(id as DifficultyId) ?? DIFFICULTY_LEVELS[0]
}

export function isDifficultyId(value: string): value is DifficultyId {
  return LEVEL_MAP.has(value as DifficultyId)
}

export interface BotThinkOption {
  /** Milliseconds per move, or null for the opponent's built-in pacing. */
  value: number | null
  label: string
}

export const BOT_THINK_OPTIONS: BotThinkOption[] = [
  { value: null, label: 'Default' },
  { value: 500, label: '0.5s' },
  { value: 1_000, label: '1s' },
  { value: 2_000, label: '2s' },
  { value: 3_000, label: '3s' },
  { value: 5_000, label: '5s' },
  { value: 10_000, label: '10s' },
]

export const LOW_CLOCK_FAST_THRESHOLD_MS = 180_000
export const LOW_CLOCK_FASTER_THRESHOLD_MS = 60_000

/** The configured cap, ignoring the low-clock speed-up. */
export function resolveThinkCap(level: DifficultyLevel, overrideMs?: number | null): number {
  return overrideMs !== null && overrideMs !== undefined && Number.isFinite(overrideMs) && overrideMs > 0
    ? Math.round(overrideMs)
    : level.profile.maxThinkMs
}

/**
 * With little clock left the engine speeds up:
 * - more than 3:00 left: full configured time
 * - 3:00 down to 1:00 inclusive: 75% of configured time (25% faster)
 * - under 1:00: 25% of configured time (75% faster)
 */
export function thinkTimeFactor(remainingMs: number): number {
  if (remainingMs > LOW_CLOCK_FAST_THRESHOLD_MS) return 1
  if (remainingMs >= LOW_CLOCK_FASTER_THRESHOLD_MS) return 0.75
  return 0.25
}

export function formatThinkTime(ms: number): string {
  const seconds = ms / 1_000
  return `${Number.isInteger(seconds) ? seconds : Number(seconds.toFixed(1))}s`
}

/**
 * Keeps the engine from spending more time than its remaining clock can afford,
 * and applies the low-clock speed-up to the configured thinking time. The
 * budget is capped well below the remaining time so a flag fall is never
 * caused by search latency.
 */
export function computeThinkBudget(
  level: DifficultyLevel,
  remainingMs: number,
  incrementMs: number,
  overrideMs?: number | null,
): number {
  if (remainingMs <= 0) return 0

  // Never gamble the game on the remaining milliseconds. Leave a safety reserve
  // that scales with the clock but stays small enough for bullet time controls.
  const reserve = Math.min(120, Math.max(12, remainingMs * 0.05))
  const usable = Math.max(0, remainingMs - reserve)
  if (usable <= 2) return 0

  // Only lean on increment when there is a reasonable amount of clock left.
  // During severe time trouble, ignore it and think for a tiny fraction of a second.
  const incrementSupport = remainingMs > 800 ? Math.min(incrementMs, 1000) * 0.15 : 0
  const share = Math.max(24, usable * 0.25 + incrementSupport)
  const configured = resolveThinkCap(level, overrideMs) * thinkTimeFactor(remainingMs)
  const capped = Math.min(configured, share, usable)

  return Math.max(1, Math.floor(capped))
}
