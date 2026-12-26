import { describe, expect, it } from 'vitest'
import {
  CHECKMATE_CP,
  analyzeGame,
  buildAnalysisGame,
  checkmateEvaluation,
  classifyMove,
  evaluationHeadline,
  evaluationLabel,
  evaluationShare,
  graphValue,
  positionFenAt,
  sameUci,
  sanForUci,
  toWhiteEval,
  type PositionEval,
} from '../src/game/analysis'
import type { MoveRecord } from '../src/game/rules'

function history(sans: string[]): MoveRecord[] {
  return sans.map((san, index) => ({ san, color: index % 2 === 0 ? 'w' : 'b' }))
}

function evalOf(partial: Partial<PositionEval>): PositionEval {
  return { cp: null, mate: null, checkmate: false, bestMove: null, depth: 12, ...partial }
}

describe('analysis game replay', () => {
  const scholarsMate = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']
  const game = buildAnalysisGame(history(scholarsMate), { winner: 'w', reason: 'checkmate' })

  it('builds one ply per move with FENs before and after', () => {
    expect(game.plies).toHaveLength(7)
    expect(game.plies[0]).toMatchObject({ ply: 1, moveNumber: 1, color: 'w', san: 'e4', uci: 'e2e4' })
    expect(game.plies[6]).toMatchObject({ ply: 7, moveNumber: 4, color: 'w', san: 'Qxf7#', uci: 'h5f7' })
    expect(game.plies[1]).toMatchObject({ ply: 2, moveNumber: 1, color: 'b', san: 'e5', uci: 'e7e5' })
    expect(game.plies[0].fenBefore).toBe(game.startFen)
    expect(game.plies[0].fenAfter).toBe(game.plies[1].fenBefore)
    expect(game.plies[6].fenAfter).toBe(game.finalFen)
    expect(game.finalTurn).toBe('b')
    expect(game.result).toEqual({ winner: 'w', reason: 'checkmate' })
  })

  it('returns the FEN at any ply index, clamped to the game', () => {
    expect(positionFenAt(game, 0)).toBe(game.startFen)
    expect(positionFenAt(game, 3)).toBe(game.plies[2].fenAfter)
    expect(positionFenAt(game, 7)).toBe(game.finalFen)
    expect(positionFenAt(game, 99)).toBe(game.finalFen)
    expect(positionFenAt(game, -4)).toBe(game.startFen)
  })

  it('handles games with no moves', () => {
    const empty = buildAnalysisGame([], { winner: 'b', reason: 'resignation' })
    expect(empty.plies).toEqual([])
    expect(positionFenAt(empty, 0)).toBe(empty.startFen)
    expect(empty.finalFen).toBe(empty.startFen)
    expect(empty.finalTurn).toBe('w')
  })

  it('converts UCI moves to SAN and rejects illegal moves', () => {
    const beforeLast = game.plies[6].fenBefore
    expect(sanForUci(beforeLast, 'h5f7')).toBe('Qxf7#')
    expect(sanForUci(game.startFen, 'e2e4')).toBe('e4')
    expect(sanForUci(beforeLast, 'e2e4')).toBeNull()
    expect(sanForUci(beforeLast, 'not-a-move')).toBeNull()
  })
})

describe('analysis evaluations', () => {
  it('flips side-to-move scores into White point of view', () => {
    expect(
      toWhiteEval({ cp: 35, mate: null, bestMove: { from: 'e7', to: 'e5' }, depth: 11 }, 'b'),
    ).toEqual({ cp: -35, mate: null, checkmate: false, bestMove: 'e7e5', depth: 11 })
    expect(toWhiteEval({ cp: 35, mate: null, bestMove: null, depth: 4 }, 'w')).toMatchObject({ cp: 35 })
    expect(toWhiteEval({ cp: null, mate: 3, bestMove: null, depth: 20 }, 'b')).toMatchObject({ mate: -3 })
    expect(
      toWhiteEval({ cp: null, mate: 2, bestMove: { from: 'a7', to: 'a8', promotion: 'q' }, depth: 20 }, 'w'),
    ).toMatchObject({ mate: 2, bestMove: 'a7a8q' })
    expect(checkmateEvaluation('w')).toMatchObject({ cp: CHECKMATE_CP, checkmate: true, bestMove: null })
    expect(checkmateEvaluation('b')).toMatchObject({ cp: -CHECKMATE_CP, checkmate: true })
  })

  it('compares UCI moves including promotions', () => {
    expect(sameUci('e2e4', 'e2e4')).toBe(true)
    expect(sameUci('a7a8q', 'a7a8q')).toBe(true)
    expect(sameUci('a7a8q', 'a7a8r')).toBe(false)
    expect(sameUci('e2e4', 'e2e3')).toBe(false)
    expect(sameUci(null, 'e2e4')).toBe(false)
    expect(sameUci('bogus', 'bogus')).toBe(true)
  })

  it('classifies moves by centipawn loss with the best move always marked best', () => {
    expect(classifyMove(500, true)).toBe('best')
    expect(classifyMove(0, false)).toBe('best')
    expect(classifyMove(10, false)).toBe('best')
    expect(classifyMove(11, false)).toBe('excellent')
    expect(classifyMove(25, false)).toBe('excellent')
    expect(classifyMove(26, false)).toBe('good')
    expect(classifyMove(50, false)).toBe('good')
    expect(classifyMove(51, false)).toBe('inaccuracy')
    expect(classifyMove(100, false)).toBe('inaccuracy')
    expect(classifyMove(101, false)).toBe('mistake')
    expect(classifyMove(250, false)).toBe('mistake')
    expect(classifyMove(251, false)).toBe('blunder')
    expect(classifyMove(-20, false)).toBe('best')
  })

  it('combines position evals with played moves (Fool\'s Mate)', () => {
    const game = buildAnalysisGame(history(['f3', 'e5', 'g4', 'Qh4#']), { winner: 'b', reason: 'checkmate' })
    const evals: PositionEval[] = [
      evalOf({ cp: 20, bestMove: 'e2e4' }),
      evalOf({ cp: -90, bestMove: 'e7e5' }),
      evalOf({ cp: -85, bestMove: 'd2d4' }),
      evalOf({ mate: -1, bestMove: 'd8h4' }),
      checkmateEvaluation('b'),
    ]
    const analyzed = analyzeGame(game, evals)

    expect(analyzed[0]).toMatchObject({
      san: 'f3',
      bestSan: 'e4',
      cpLoss: 110,
      quality: 'mistake',
    })
    expect(analyzed[1]).toMatchObject({ san: 'e5', bestSan: 'e5', cpLoss: 5, quality: 'best' })
    expect(analyzed[2]).toMatchObject({
      san: 'g4',
      bestSan: 'd4',
      cpLoss: 9915,
      quality: 'blunder',
    })
    expect(analyzed[3]).toMatchObject({ san: 'Qh4#', bestSan: 'Qh4#', cpLoss: 0, quality: 'best' })
    expect(analyzed[3].evalAfter?.checkmate).toBe(true)
  })

  it('leaves moves pending until both neighbouring positions are evaluated', () => {
    const game = buildAnalysisGame(history(['e4', 'e5']), null)
    const evals: Array<PositionEval | null> = [evalOf({ cp: 30, bestMove: 'e2e4' }), null, null]
    const analyzed = analyzeGame(game, evals)
    expect(analyzed[0]).toMatchObject({ bestSan: 'e4', quality: null, cpLoss: null, evalAfter: null })
    expect(analyzed[1]).toMatchObject({ quality: null, bestSan: null })
  })

  it('formats evaluations, verdicts and bar shares', () => {
    expect(evaluationLabel(null)).toBe('…')
    expect(evaluationLabel(evalOf({ cp: 35 }))).toBe('+0.35')
    expect(evaluationLabel(evalOf({ cp: -120 }))).toBe('-1.20')
    expect(evaluationLabel(evalOf({ cp: 0 }))).toBe('0.00')
    expect(evaluationLabel(evalOf({ cp: 1250 }))).toBe('+13')
    expect(evaluationLabel(evalOf({ mate: 2 }))).toBe('M2')
    expect(evaluationLabel(evalOf({ mate: -4 }))).toBe('-M4')
    expect(evaluationLabel(checkmateEvaluation('w'))).toBe('M#')
    expect(evaluationLabel(checkmateEvaluation('b'))).toBe('M#')

    expect(evaluationHeadline(null)).toBe('Waiting for Stockfish…')
    expect(evaluationHeadline(evalOf({ cp: 15 }))).toBe('Roughly equal')
    expect(evaluationHeadline(evalOf({ cp: 70 }))).toBe('White is slightly better')
    expect(evaluationHeadline(evalOf({ cp: -180 }))).toBe('Black is clearly better')
    expect(evaluationHeadline(evalOf({ cp: 450 }))).toBe('White is winning')
    expect(evaluationHeadline(evalOf({ mate: 3 }))).toBe('White has a forced mate in 3')
    expect(evaluationHeadline(evalOf({ mate: -2 }))).toBe('Black has a forced mate in 2')
    expect(evaluationHeadline(checkmateEvaluation('w'))).toBe('White has checkmated Black')
    expect(evaluationHeadline(checkmateEvaluation('b'))).toBe('Black has checkmated White')

    expect(evaluationShare(null)).toBe(0.5)
    expect(evaluationShare(evalOf({ cp: 0 }))).toBe(0.5)
    expect(evaluationShare(checkmateEvaluation('w'))).toBe(1)
    expect(evaluationShare(checkmateEvaluation('b'))).toBe(0)
    expect(evaluationShare(evalOf({ mate: 2 }))).toBeCloseTo(0.985)
    expect(evaluationShare(evalOf({ mate: -2 }))).toBeCloseTo(0.015)
    expect(evaluationShare(evalOf({ cp: 400 }))).toBeGreaterThan(0.75)
    expect(evaluationShare(evalOf({ cp: -400 }))).toBeLessThan(0.25)

    expect(graphValue(null)).toBe(0)
    expect(graphValue(evalOf({ cp: 250 }))).toBe(0.5)
    expect(graphValue(evalOf({ cp: 900 }))).toBe(1)
    expect(graphValue(evalOf({ cp: -250 }))).toBe(-0.5)
    expect(graphValue(evalOf({ cp: -900 }))).toBe(-1)
    expect(graphValue(evalOf({ mate: 1 }))).toBe(1)
    expect(graphValue(evalOf({ mate: -1 }))).toBe(-1)
    expect(graphValue(checkmateEvaluation('w'))).toBe(1)
    expect(graphValue(checkmateEvaluation('b'))).toBe(-1)
  })
})
