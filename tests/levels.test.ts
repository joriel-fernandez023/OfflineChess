import { describe, expect, it } from 'vitest'
import {
  DIFFICULTY_IDS,
  DIFFICULTY_LEVELS,
  computeThinkBudget,
  getLevel,
  isDifficultyId,
  resolveThinkCap,
  thinkTimeFactor,
} from '../src/game/levels'

describe('difficulty levels', () => {
  it('lists the eleven opponents with the exact requested names in order', () => {
    expect(DIFFICULTY_LEVELS.map((level) => level.name)).toEqual([
      'Beginner',
      'Average',
      'Intermediate I',
      'Intermediate II',
      'Advance I',
      'Advance II',
      'Expert',
      'Master',
      'Grandmaster',
      'Super Grandmaster',
      'Modern Chess Engine',
    ])
    expect(DIFFICULTY_LEVELS.map((level) => level.id)).toEqual([...DIFFICULTY_IDS])
  })

  it('gives every level a distinct strength profile', () => {
    const signatures = DIFFICULTY_LEVELS.map((level) =>
      JSON.stringify({
        skill: level.profile.skill,
        elo: level.profile.elo,
        depth: level.profile.depth,
        multiPv: level.profile.multiPv,
        maxThinkMs: level.profile.maxThinkMs,
        fixedDepth: level.profile.fixedDepth,
      }),
    )
    expect(new Set(signatures).size).toBe(DIFFICULTY_LEVELS.length)
  })

  it('keeps Elo-limited levels in ascending order and leaves Modern unrestricted', () => {
    const elos = DIFFICULTY_LEVELS.map((level) => level.profile.elo).filter((elo): elo is number => elo !== null)
    expect(elos).toEqual([...elos].sort((a, b) => a - b))
    expect(new Set(elos).size).toBe(elos.length)

    const modern = DIFFICULTY_LEVELS[DIFFICULTY_LEVELS.length - 1]
    expect(modern.id).toBe('modern')
    expect(modern.profile.elo).toBeNull()
    expect(modern.profile.depth).toBeNull()
    expect(modern.profile.skill).toBe(20)
  })

  it('uses MultiPV candidate selection only on the learning tiers', () => {
    for (const level of DIFFICULTY_LEVELS) {
      if (level.profile.multiPv > 1) {
        expect(level.profile.elo).toBeNull()
        expect(level.profile.weights).toHaveLength(level.profile.multiPv)
        const weightSum = level.profile.weights.reduce((sum, weight) => sum + weight, 0)
        expect(weightSum).toBeCloseTo(1, 5)
      } else {
        expect(level.profile.weights).toHaveLength(1)
      }
    }
  })

  it('resolves levels by id and validates ids', () => {
    expect(getLevel('advance-2').name).toBe('Advance II')
    expect(getLevel('does-not-exist').id).toBe('beginner')
    expect(isDifficultyId('super-grandmaster')).toBe(true)
    expect(isDifficultyId('none')).toBe(false)
  })
})

describe('engine think budget', () => {
  it('returns zero when no time remains', () => {
    expect(computeThinkBudget(getLevel('expert'), 0, 0)).toBe(0)
    expect(computeThinkBudget(getLevel('expert'), -100, 0)).toBe(0)
  })

  it('never spends the whole remaining clock', () => {
    for (const level of DIFFICULTY_LEVELS) {
      for (const remaining of [250, 800, 2_000, 10_000, 60_000, 600_000]) {
        const budget = computeThinkBudget(level, remaining, 2_000)
        expect(budget).toBeGreaterThanOrEqual(0)
        expect(budget).toBeLessThan(remaining)
      }
    }
  })

  it('caps thinking by the level maximum on a comfortable clock', () => {
    const modern = getLevel('modern')
    expect(computeThinkBudget(modern, 600_000, 10_000)).toBe(modern.profile.maxThinkMs)
    const beginner = getLevel('beginner')
    expect(computeThinkBudget(beginner, 600_000, 0)).toBe(beginner.profile.maxThinkMs)
  })

  it('scales down in severe time trouble', () => {
    const expert = getLevel('expert')
    const comfortable = computeThinkBudget(expert, 100_000, 0)
    const scramble = computeThinkBudget(expert, 1_000, 0)
    expect(scramble).toBeGreaterThan(0)
    expect(scramble).toBeLessThan(comfortable)
    expect(scramble).toBeLessThan(250)
  })

  it('uses the configured bot thinking override or the level default', () => {
    const expert = getLevel('expert')
    const beginner = getLevel('beginner')
    expect(resolveThinkCap(expert, null)).toBe(expert.profile.maxThinkMs)
    expect(resolveThinkCap(expert, undefined)).toBe(expert.profile.maxThinkMs)
    expect(resolveThinkCap(expert, 5_000)).toBe(5_000)
    expect(resolveThinkCap(beginner, 5_000)).toBe(5_000)
    expect(computeThinkBudget(expert, 600_000, 0, 5_000)).toBe(5_000)
    expect(computeThinkBudget(beginner, 600_000, 0, 5_000)).toBe(5_000)
  })

  it('speeds the bot up from 3:00 to 1:00 and again under 1:00', () => {
    const expert = getLevel('expert')
    expect(thinkTimeFactor(600_000)).toBe(1)
    expect(thinkTimeFactor(180_001)).toBe(1)
    expect(thinkTimeFactor(180_000)).toBe(0.75)
    expect(thinkTimeFactor(120_000)).toBe(0.75)
    expect(thinkTimeFactor(60_000)).toBe(0.75)
    expect(thinkTimeFactor(59_999)).toBe(0.25)

    expect(computeThinkBudget(expert, 600_000, 0, 4_000)).toBe(4_000)
    expect(computeThinkBudget(expert, 180_000, 0, 4_000)).toBe(3_000)
    expect(computeThinkBudget(expert, 60_000, 0, 4_000)).toBe(3_000)
    expect(computeThinkBudget(expert, 59_999, 0, 4_000)).toBe(1_000)
    expect(computeThinkBudget(expert, 180_000, 0)).toBe(900)
    expect(computeThinkBudget(expert, 59_999, 0)).toBe(300)
  })
})
