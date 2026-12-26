import type { PieceSymbol } from 'chess.js'
import type { Color } from '../game/types'

export const PIECE_NAMES: Record<PieceSymbol, string> = {
  k: 'King',
  q: 'Queen',
  r: 'Rook',
  b: 'Bishop',
  n: 'Knight',
  p: 'Pawn',
}

export const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
}

export function pieceLabel(color: Color, type: PieceSymbol): string {
  return `${color === 'w' ? 'White' : 'Black'} ${PIECE_NAMES[type]}`
}

export function capturedValue(pieces: PieceSymbol[]): number {
  return pieces.reduce((sum, piece) => sum + PIECE_VALUES[piece], 0)
}
