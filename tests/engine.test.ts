import { describe, expect, it } from 'vitest'
import {
  boardOrientationFor,
  engineMoveToCoordinates,
  moveSearchCommand,
  parseUciMove,
} from '../src/game/engine'
import { DIFFICULTY_LEVELS, getLevel } from '../src/game/levels'

describe('engine move parsing', () => {
  it('parses ordinary UCI moves', () => {
    expect(parseUciMove('e2e4')).toEqual({ from: 'e2', to: 'e4' })
    expect(parseUciMove('g1f3')).toEqual({ from: 'g1', to: 'f3' })
    expect(parseUciMove('  a7a8  ')).toEqual({ from: 'a7', to: 'a8' })
  })

  it('parses promotion moves', () => {
    expect(parseUciMove('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' })
    expect(parseUciMove('a2b1n')).toEqual({ from: 'a2', to: 'b1', promotion: 'n' })
  })

  it('rejects null moves and malformed strings', () => {
    expect(parseUciMove('(none)')).toBeNull()
    expect(parseUciMove('0000')).toBeNull()
    expect(parseUciMove('')).toBeNull()
    expect(parseUciMove('e2e9')).toBeNull()
    expect(parseUciMove('e7e8k')).toBeNull()
    expect(parseUciMove('bestmove e2e4')).toBeNull()
    expect(parseUciMove('e2e4q')).not.toBeNull()
  })

  it('maps engine moves to chess.js coordinates', () => {
    expect(engineMoveToCoordinates({ from: 'e7', to: 'e8', promotion: 'r' })).toEqual({
      from: 'e7',
      to: 'e8',
      promotion: 'r',
    })
    expect(engineMoveToCoordinates({ from: 'e2', to: 'e4' })).toEqual({ from: 'e2', to: 'e4' })
  })

  it('flips the board for a human playing Black', () => {
    expect(boardOrientationFor('w')).toBe('white')
    expect(boardOrientationFor('b')).toBe('black')
  })

  it('keeps level depth caps for default pacing', () => {
    const beginner = getLevel('beginner')
    const modern = getLevel('modern')
    expect(beginner.profile.fixedDepth).toBe(true)
    expect(moveSearchCommand(beginner.profile, 5_000)).toBe('go movetime 5000 depth 1')
    expect(moveSearchCommand(getLevel('advance-2').profile, 1_500)).toBe('go movetime 1500 depth 8')
    expect(moveSearchCommand(modern.profile, 1_500)).toBe('go movetime 1500')
  })

  it('searches by time alone on every level when a thinking time is chosen', () => {
    for (const level of DIFFICULTY_LEVELS) {
      expect(moveSearchCommand(level.profile, 5_000, false)).toBe('go movetime 5000')
      const defaultCommand = moveSearchCommand(level.profile, 5_000)
      if (level.profile.depth === null) {
        expect(defaultCommand).toBe('go movetime 5000')
      } else {
        expect(defaultCommand).toBe(`go movetime 5000 depth ${level.profile.depth}`)
      }
    }
  })
})
