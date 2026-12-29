import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { applyPreMove, buildPreMoveTargets, preMoveMoves } from '../src/game/premove'

describe('pre-moves', () => {
  it('previews moves for the side that is waiting', () => {
    const chess = new Chess()
    const blackMoves = preMoveMoves(chess, 'b')
    expect(blackMoves.some((move) => move.from === 'e7' && move.to === 'e5')).toBe(true)
    expect(blackMoves.some((move) => move.from === 'g8' && move.to === 'f6')).toBe(true)

    chess.move('e4')
    const whiteMoves = preMoveMoves(chess, 'w')
    expect(whiteMoves.some((move) => move.from === 'd2' && move.to === 'd4')).toBe(true)
    expect(whiteMoves.some((move) => move.from === 'g1' && move.to === 'f3')).toBe(true)
  })

  it('builds preview targets with capture flags for one waiting piece', () => {
    const chess = new Chess()
    for (const san of ['e4', 'd5']) chess.move(san)
    // White is waiting while Black is to move; White's e4 pawn can capture on d5.
    const targets = buildPreMoveTargets(chess, 'w', 'e4')
    expect(targets.get('d5')).toBe(true)
    expect(targets.has('e5')).toBe(true)

    const pawnTargets = buildPreMoveTargets(new Chess(), 'b', 'e7')
    expect(pawnTargets.get('e6')).toBe(false)
    expect(pawnTargets.get('e5')).toBe(false)
  })

  it('only plays a queued move once the real turn arrives and it is legal', () => {
    const chess = new Chess()
    expect(applyPreMove(chess, { from: 'e7', to: 'e5', color: 'b' })).toBeNull()

    chess.move('e4')
    const played = applyPreMove(chess, { from: 'e7', to: 'e5', color: 'b' })
    expect(played?.san).toBe('e5')
    expect(chess.turn()).toBe('w')

    const afterWhite = new Chess()
    afterWhite.move('e4')
    expect(applyPreMove(afterWhite, { from: 'e7', to: 'e4', color: 'b' })).toBeNull()
    expect(afterWhite.turn()).toBe('b')
    expect(afterWhite.history()).toEqual(['e4'])
  })

  it('honours the chosen promotion piece and rejects stale ones', () => {
    const chess = new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1')
    const played = applyPreMove(chess, { from: 'a7', to: 'a8', color: 'w', promotion: 'n' })
    expect(played?.san).toBe('a8=N')
    expect(played?.promotion).toBe('n')

    const stale = new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1')
    expect(applyPreMove(stale, { from: 'a7', to: 'a8', color: 'b', promotion: 'q' })).toBeNull()
  })
})
