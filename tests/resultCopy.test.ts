import { describe, expect, it } from 'vitest'
import { getResultCopy } from '../src/game/resultCopy'
import type { GameConfig } from '../src/game/types'

const singleWhite: GameConfig = {
  id: 1,
  mode: 'single',
  difficulty: 'expert',
  humanColor: 'w',
  sideChoice: 'w',
  timeControl: { minutes: 10, incrementSeconds: 0 },
}

const singleBlack: GameConfig = { ...singleWhite, humanColor: 'b', sideChoice: 'b' }

const local: GameConfig = {
  id: 2,
  mode: 'local',
  difficulty: null,
  humanColor: 'w',
  sideChoice: 'w',
  timeControl: { minutes: 5, incrementSeconds: 3 },
}

describe('result dialog copy', () => {
  it('celebrates a human checkmate in single player', () => {
    expect(getResultCopy({ winner: 'w', reason: 'checkmate' }, singleWhite)).toEqual({
      kicker: 'Checkmate',
      title: 'You win',
      detail: 'White checkmated Black.',
    })
  })

  it('names Stockfish as the winner when the human loses', () => {
    expect(getResultCopy({ winner: 'w', reason: 'checkmate' }, singleBlack)).toEqual({
      kicker: 'Checkmate',
      title: 'Stockfish wins',
      detail: 'White checkmated Black.',
    })
  })

  it('names the winning side in local multiplayer', () => {
    expect(getResultCopy({ winner: 'b', reason: 'checkmate' }, local)).toEqual({
      kicker: 'Checkmate',
      title: 'Black wins',
      detail: 'Black checkmated White.',
    })
  })

  it('explains timeouts from the perspective of who flagged', () => {
    expect(getResultCopy({ winner: 'b', reason: 'timeout' }, singleWhite)).toEqual({
      kicker: "Time's up",
      title: 'Stockfish wins',
      detail: 'White ran out of time. Black takes the game.',
    })
    expect(getResultCopy({ winner: 'w', reason: 'timeout' }, singleWhite)).toEqual({
      kicker: "Time's up",
      title: 'You win',
      detail: 'Black ran out of time. White takes the game.',
    })
    expect(getResultCopy({ winner: 'w', reason: 'timeout' }, singleBlack)).toEqual({
      kicker: "Time's up",
      title: 'Stockfish wins',
      detail: 'Black ran out of time. White takes the game.',
    })
  })

  it('handles resignation', () => {
    expect(getResultCopy({ winner: 'b', reason: 'resignation' }, singleWhite)).toEqual({
      kicker: 'Resignation',
      title: 'Stockfish wins',
      detail: 'White resigned the game.',
    })
  })

  it('handles every draw reason', () => {
    const stalemate = getResultCopy({ winner: null, reason: 'stalemate' }, local)
    expect(stalemate.kicker).toBe('Stalemate')
    expect(stalemate.title).toBe('Draw')

    const material = getResultCopy({ winner: null, reason: 'insufficient-material' }, singleWhite)
    expect(material.kicker).toBe('Insufficient material')

    const repetition = getResultCopy({ winner: null, reason: 'threefold-repetition' }, singleWhite)
    expect(repetition.kicker).toBe('Threefold repetition')

    const fifty = getResultCopy({ winner: null, reason: 'fifty-move' }, singleWhite)
    expect(fifty.kicker).toBe('Fifty-move rule')

    const draw = getResultCopy({ winner: null, reason: 'draw' }, singleWhite)
    expect(draw.kicker).toBe('Draw')
    expect(draw.detail.length).toBeGreaterThan(0)
  })
})
