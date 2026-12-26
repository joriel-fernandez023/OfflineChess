import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import type { Color, GameResult } from './types'

export type BoardGrid = ReturnType<Chess['board']>

export interface MoveRecord {
  san: string
  color: Color
  captured?: PieceSymbol
}

export interface GameSnapshot {
  fen: string
  turn: Color
  ply: number
  status: 'playing' | 'over'
  inCheck: boolean
  /** Square of the king that is currently in check, for highlighting. */
  checkSquare: Square | null
  /** Board position rendered by the UI. */
  board: BoardGrid
  result: GameResult | null
  lastMove: { from: string; to: string } | null
  /** Pieces each side has captured (the opponent's missing pieces). */
  capturedBy: Record<Color, PieceSymbol[]>
  history: MoveRecord[]
}

export function determineResult(chess: Chess): GameResult | null {
  const turn = chess.turn()

  if (chess.isCheckmate()) {
    return { winner: turn === 'w' ? 'b' : 'w', reason: 'checkmate' }
  }
  if (chess.isStalemate()) {
    return { winner: null, reason: 'stalemate' }
  }
  if (chess.isInsufficientMaterial()) {
    return { winner: null, reason: 'insufficient-material' }
  }
  if (chess.isThreefoldRepetition()) {
    return { winner: null, reason: 'threefold-repetition' }
  }
  if (chess.isDrawByFiftyMoves()) {
    return { winner: null, reason: 'fifty-move' }
  }
  if (chess.isDraw()) {
    return { winner: null, reason: 'draw' }
  }
  return null
}

export function buildSnapshot(chess: Chess, lastMove: Move | null = null): GameSnapshot {
  const result = determineResult(chess)
  const verboseHistory = chess.history({ verbose: true })
  const capturedBy: Record<Color, PieceSymbol[]> = { w: [], b: [] }
  const history: MoveRecord[] = []

  for (const move of verboseHistory) {
    history.push({ san: move.san, color: move.color, captured: move.captured })
    if (move.captured) capturedBy[move.color].push(move.captured)
  }

  const latest = lastMove ?? verboseHistory[verboseHistory.length - 1] ?? null
  const turn = chess.turn()
  const inCheck = chess.isCheck()
  const checkSquare = inCheck ? (chess.findPiece({ type: 'k', color: turn })[0] ?? null) : null

  return {
    fen: chess.fen(),
    turn,
    ply: verboseHistory.length,
    status: result ? 'over' : 'playing',
    inCheck,
    checkSquare,
    board: chess.board(),
    result,
    lastMove: latest ? { from: latest.from, to: latest.to } : null,
    capturedBy,
    history,
  }
}

export function initialSnapshot(): GameSnapshot {
  return buildSnapshot(new Chess())
}
