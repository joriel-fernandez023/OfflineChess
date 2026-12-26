import { Chess } from 'chess.js'
import { parseUciMove, type EngineEvaluation, type EngineMove } from './engine'
import type { MoveRecord } from './rules'
import type { Color, GameResult } from './types'

/** How long Stockfish spends on each position during the post-game review. */
export const ANALYSIS_MOVETIME_MS = 220

export type MoveQuality = 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'

export const MOVE_QUALITIES: MoveQuality[] = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder']

export const QUALITY_LABELS: Record<MoveQuality, string> = {
  best: 'Best',
  excellent: 'Excellent',
  good: 'Good',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
}

export interface PositionEval {
  /** Centipawns from White's point of view, unless mate or checkmate applies. */
  cp: number | null
  /** Signed moves to mate from White's point of view; positive means White mates. */
  mate: number | null
  /** True when the position on the board is already checkmate (cp is then ±CHECKMATE_CP). */
  checkmate: boolean
  /** Engine's preferred move in UCI coordinates. */
  bestMove: string | null
  /** Search depth reported by the engine. */
  depth: number
}

export interface AnalysisPly {
  /** 1-based ply number. */
  ply: number
  /** 1-based full-move number. */
  moveNumber: number
  color: Color
  san: string
  /** Played move in UCI coordinates (from, to, optional promotion). */
  uci: string
  fenBefore: string
  fenAfter: string
}

export interface AnalysisGame {
  plies: AnalysisPly[]
  startFen: string
  finalFen: string
  finalTurn: Color
  result: GameResult | null
}

export interface AnalyzedPly extends AnalysisPly {
  bestMove: string | null
  bestSan: string | null
  evalBefore: PositionEval | null
  evalAfter: PositionEval | null
  /** Centipawns (mate positions count as ±MATE_WEIGHT) lost compared with the best move. */
  cpLoss: number | null
  quality: MoveQuality | null
}

export const CHECKMATE_CP = 10_000
const MATE_WEIGHT = 10_000
const MAX_CP_WEIGHT = 1_000

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function uciFromEngineMove(move: EngineMove): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`
}

/** True when two UCI moves describe the same from/to/promotion. */
export function sameUci(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false
  const left = parseUciMove(a)
  const right = parseUciMove(b)
  if (!left || !right) return a.trim().toLowerCase() === b.trim().toLowerCase()
  return (
    left.from === right.from &&
    left.to === right.to &&
    (left.promotion ?? '').toLowerCase() === (right.promotion ?? '').toLowerCase()
  )
}

/** Converts an engine score (side-to-move POV) into White's point of view. */
export function toWhiteEval(engineEval: EngineEvaluation, sideToMove: Color): PositionEval {
  const sign = sideToMove === 'w' ? 1 : -1
  return {
    cp: engineEval.cp === null ? null : sign * engineEval.cp,
    mate: engineEval.mate === null ? null : sign * engineEval.mate,
    checkmate: false,
    bestMove: engineEval.bestMove ? uciFromEngineMove(engineEval.bestMove) : null,
    depth: engineEval.depth,
  }
}

/** Synthetic evaluation for a position that is already checkmate. */
export function checkmateEvaluation(winner: Color): PositionEval {
  return {
    cp: winner === 'w' ? CHECKMATE_CP : -CHECKMATE_CP,
    mate: null,
    checkmate: true,
    bestMove: null,
    depth: 0,
  }
}

/** Replays the SAN history into per-ply FENs for the review board. */
export function buildAnalysisGame(history: MoveRecord[], result: GameResult | null): AnalysisGame {
  const chess = new Chess()
  const plies: AnalysisPly[] = []

  for (let index = 0; index < history.length; index += 1) {
    const record = history[index]
    const fenBefore = chess.fen()
    const move = chess.move(record.san)
    const uci = `${move.from}${move.to}${move.promotion ?? ''}`
    plies.push({
      ply: index + 1,
      moveNumber: Math.floor(index / 2) + 1,
      color: move.color,
      san: move.san,
      uci,
      fenBefore,
      fenAfter: chess.fen(),
    })
  }

  return {
    plies,
    startFen: new Chess().fen(),
    finalFen: chess.fen(),
    finalTurn: chess.turn(),
    result,
  }
}

/** FEN after `moveIndex` plies (0 = start position). */
export function positionFenAt(game: AnalysisGame, moveIndex: number): string {
  if (moveIndex <= 0 || game.plies.length === 0) return game.startFen
  const index = Math.min(moveIndex, game.plies.length) - 1
  return game.plies[index].fenAfter
}

/** Returns the SAN for a UCI move in a position, or null when the move is not legal. */
export function sanForUci(fen: string, uci: string): string | null {
  const move = parseUciMove(uci)
  if (!move) return null
  try {
    const chess = new Chess(fen)
    const played = chess.move({
      from: move.from,
      to: move.to,
      ...(move.promotion ? { promotion: move.promotion } : {}),
    })
    return played.san
  } catch {
    return null
  }
}

function evalWeight(evaluation: PositionEval): number {
  if (evaluation.checkmate) {
    return (evaluation.cp ?? 0) >= 0 ? MATE_WEIGHT : -MATE_WEIGHT
  }
  if (evaluation.mate !== null) {
    if (evaluation.mate > 0) return MATE_WEIGHT
    if (evaluation.mate < 0) return -MATE_WEIGHT
    return 0
  }
  return clamp(evaluation.cp ?? 0, -MAX_CP_WEIGHT, MAX_CP_WEIGHT)
}

/** Numeric value for the side who just moved (positive is good for that player). */
function valueForMover(evaluation: PositionEval, mover: Color): number {
  const whiteValue = evalWeight(evaluation)
  return mover === 'w' ? whiteValue : -whiteValue
}

export function classifyMove(cpLoss: number, isBest: boolean): MoveQuality {
  const loss = Math.max(0, cpLoss)
  if (isBest || loss <= 10) return 'best'
  if (loss <= 25) return 'excellent'
  if (loss <= 50) return 'good'
  if (loss <= 100) return 'inaccuracy'
  if (loss <= 250) return 'mistake'
  return 'blunder'
}

/** Combines the per-position evaluations with the played moves. */
export function analyzeGame(
  game: AnalysisGame,
  evals: ReadonlyArray<PositionEval | null | undefined>,
): AnalyzedPly[] {
  return game.plies.map((ply, index) => {
    const evalBefore = evals[index] ?? null
    const evalAfter = evals[index + 1] ?? null
    const bestMove = evalBefore?.bestMove ?? null
    const bestSan = bestMove ? (sanForUci(ply.fenBefore, bestMove) ?? bestMove) : null

    if (!evalBefore || !evalAfter) {
      return { ...ply, bestMove, bestSan, evalBefore, evalAfter, cpLoss: null, quality: null }
    }

    const isBest = bestMove !== null && sameUci(ply.uci, bestMove)
    const cpLoss = Math.max(0, valueForMover(evalBefore, ply.color) - valueForMover(evalAfter, ply.color))
    const quality = classifyMove(cpLoss, isBest)
    return { ...ply, bestMove, bestSan, evalBefore, evalAfter, cpLoss, quality }
  })
}

/** White's share (0..1) of the evaluation bar. */
export function evaluationShare(evaluation: PositionEval | null): number {
  if (!evaluation) return 0.5
  if (evaluation.checkmate) return (evaluation.cp ?? 0) > 0 ? 1 : 0
  if (evaluation.mate !== null && evaluation.mate !== 0) return evaluation.mate > 0 ? 0.985 : 0.015
  const cp = clamp(evaluation.cp ?? 0, -1000, 1000)
  return 1 / (1 + Math.exp(-cp / 300))
}

/** Evaluation graph value in -1..1 (positive favours White, saturated at roughly five pawns). */
export function graphValue(evaluation: PositionEval | null): number {
  if (!evaluation) return 0
  if (evaluation.checkmate) return (evaluation.cp ?? 0) > 0 ? 1 : -1
  if (evaluation.mate !== null && evaluation.mate !== 0) return evaluation.mate > 0 ? 1 : -1
  return clamp((evaluation.cp ?? 0) / 500, -1, 1)
}

/** Formats a White-POV evaluation as a compact score such as "+0.35", "-M3" or "M#". */
export function evaluationLabel(evaluation: PositionEval | null): string {
  if (!evaluation) return '…'
  if (evaluation.checkmate) return 'M#'
  if (evaluation.mate !== null) {
    if (evaluation.mate === 0) return 'M#'
    const distance = Math.abs(evaluation.mate)
    return evaluation.mate > 0 ? `M${distance}` : `-M${distance}`
  }
  const cp = evaluation.cp ?? 0
  if (cp === 0) return '0.00'
  const pawns = Math.abs(cp) / 100
  const text = pawns >= 10 ? pawns.toFixed(0) : pawns.toFixed(2)
  return `${cp > 0 ? '+' : '-'}${text}`
}

/** One-line plain-English verdict for a White-POV evaluation. */
export function evaluationHeadline(evaluation: PositionEval | null): string {
  if (!evaluation) return 'Waiting for Stockfish…'
  if (evaluation.checkmate) {
    return (evaluation.cp ?? 0) > 0 ? 'White has checkmated Black' : 'Black has checkmated White'
  }
  if (evaluation.mate !== null) {
    if (evaluation.mate === 0) return 'Forced mate'
    const side = evaluation.mate > 0 ? 'White' : 'Black'
    return `${side} has a forced mate in ${Math.abs(evaluation.mate)}`
  }
  const cp = evaluation.cp ?? 0
  if (Math.abs(cp) < 30) return 'Roughly equal'
  const side = cp > 0 ? 'White' : 'Black'
  if (Math.abs(cp) < 100) return `${side} is slightly better`
  if (Math.abs(cp) < 300) return `${side} is clearly better`
  return `${side} is winning`
}
