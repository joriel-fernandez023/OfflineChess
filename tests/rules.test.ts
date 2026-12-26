import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { buildSnapshot, determineResult, initialSnapshot } from '../src/game/rules'

describe('game rules snapshots', () => {
  it('starts from the standard position with White to move', () => {
    const snapshot = initialSnapshot()
    expect(snapshot.status).toBe('playing')
    expect(snapshot.result).toBeNull()
    expect(snapshot.turn).toBe('w')
    expect(snapshot.ply).toBe(0)
    expect(snapshot.inCheck).toBe(false)
    expect(snapshot.checkSquare).toBeNull()
    expect(snapshot.board).toHaveLength(8)
    expect(snapshot.board[0][4]).toMatchObject({ color: 'b', type: 'k' })
    expect(snapshot.board[7][4]).toMatchObject({ color: 'w', type: 'k' })
    expect(snapshot.capturedBy).toEqual({ w: [], b: [] })
    expect(snapshot.history).toEqual([])
  })

  it("detects Fool's Mate, checkmate square and captured material", () => {
    const chess = new Chess()
    const moves = ['f3', 'e5', 'g4', 'Qh4#']
    let last = null
    for (const san of moves) last = chess.move(san)
    const snapshot = buildSnapshot(chess, last)

    expect(snapshot.status).toBe('over')
    expect(snapshot.result).toEqual({ winner: 'b', reason: 'checkmate' })
    expect(snapshot.inCheck).toBe(true)
    expect(snapshot.checkSquare).toBe('e1')
    expect(snapshot.turn).toBe('w')
    expect(snapshot.ply).toBe(4)
    expect(snapshot.history.map((move) => move.san)).toEqual(['f3', 'e5', 'g4', 'Qh4#'])
    expect(snapshot.lastMove).toEqual({ from: 'd8', to: 'h4' })
  })

  it('tracks captured pieces per side, including en passant', () => {
    const chess = new Chess()
    // 1. e4 a6 2. e5 d5 3. exd6 (en passant) cxd6? no: after exd6 black pawn from d5 is captured by White.
    const moves = ['e4', 'a6', 'e5', 'd5', 'exd6']
    let last = null
    for (const san of moves) last = chess.move(san)
    const snapshot = buildSnapshot(chess, last)
    expect(snapshot.ply).toBe(5)
    expect(snapshot.capturedBy.w).toEqual(['p'])
    expect(snapshot.capturedBy.b).toEqual([])
    expect(snapshot.result).toBeNull()
  })

  it('reports insufficient material as a draw', () => {
    const chess = new Chess('8/8/4k3/8/8/4K3/8/8 w - - 0 1')
    const snapshot = buildSnapshot(chess)
    expect(snapshot.status).toBe('over')
    expect(snapshot.result).toEqual({ winner: null, reason: 'insufficient-material' })
    expect(snapshot.checkSquare).toBeNull()
  })

  it('reports threefold repetition as a draw', () => {
    const chess = new Chess()
    for (const san of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) {
      chess.move(san)
    }
    expect(determineResult(chess)).toEqual({ winner: null, reason: 'threefold-repetition' })
  })

  it('reports stalemate as a draw', () => {
    // Black king on h8, white queen on g6, white king on f7: Black has no legal move and is not in check.
    const chess = new Chess('7k/5K2/6Q1/8/8/8/8/8 b - - 0 1')
    const snapshot = buildSnapshot(chess)
    expect(snapshot.status).toBe('over')
    expect(snapshot.inCheck).toBe(false)
    expect(snapshot.result).toEqual({ winner: null, reason: 'stalemate' })
  })
})
