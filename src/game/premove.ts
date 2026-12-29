import { Chess, type Move, type Square } from 'chess.js'
import type { PromotionPiece } from './engine'
import type { Color } from './types'

export interface PreMove {
  from: Square
  to: Square
  color: Color
  promotion?: PromotionPiece
}

export function isMoveCapture(move: Move): boolean {
  // chess.js flags en passant separately from ordinary captures.
  return move.isCapture() || move.isEnPassant()
}

/**
 * Candidate destinations for the side that is waiting. The position is copied
 * with the side to move switched to the waiting colour so sliding pieces, pawn
 * pushes, castling and captures can all be previewed while the opponent moves.
 * Nothing is committed here: the move is re-checked on the real game position
 * once the opponent's move has landed.
 */
export function preMoveMoves(chess: Chess, color: Color, from?: Square): Move[] {
  const parts = chess.fen().split(' ')
  if (parts.length < 6) return []

  if (parts[1] !== color) {
    parts[1] = color
    // En passant belongs to the side actually on move, not the waiting side.
    parts[3] = '-'
  }

  let preview: Chess
  try {
    preview = new Chess(parts.join(' '))
  } catch {
    return []
  }

  return from ? preview.moves({ square: from, verbose: true }) : preview.moves({ verbose: true })
}

/** Legal-looking destinations for one waiting piece, mapped to capture flags. */
export function buildPreMoveTargets(chess: Chess, color: Color, square: Square): Map<Square, boolean> {
  const targets = new Map<Square, boolean>()
  for (const move of preMoveMoves(chess, color, square)) {
    targets.set(move.to, (targets.get(move.to) ?? false) || isMoveCapture(move))
  }
  return targets
}

/** Plays a queued move only if it is legal in the real, updated game position. */
export function applyPreMove(chess: Chess, preMove: PreMove): Move | null {
  if (chess.turn() !== preMove.color) return null

  const options = chess.moves({ square: preMove.from, verbose: true }).filter((move) => move.to === preMove.to)
  if (options.length === 0) return null

  let promotion = preMove.promotion
  if (options.some((move) => move.isPromotion())) {
    if (!promotion) {
      const queen = options.find((move) => move.promotion === 'q')
      if (!queen) return null
      promotion = 'q'
    } else if (!options.some((move) => move.promotion === promotion)) {
      return null
    }
  }

  try {
    return chess.move(promotion ? { from: preMove.from, to: preMove.to, promotion } : { from: preMove.from, to: preMove.to })
  } catch {
    return null
  }
}
