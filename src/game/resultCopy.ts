import type { Color, GameConfig, GameResult } from './types'

const DRAW_KICKERS: Partial<Record<GameResult['reason'], string>> = {
  stalemate: 'Stalemate',
  'insufficient-material': 'Insufficient material',
  'threefold-repetition': 'Threefold repetition',
  'fifty-move': 'Fifty-move rule',
  draw: 'Draw',
}

const DRAW_DETAILS: Record<string, string> = {
  stalemate: 'The side to move has no legal move, but is not in check.',
  'insufficient-material': 'Neither side has enough material left to deliver checkmate.',
  'threefold-repetition': 'The same position appeared three times. The game is drawn.',
  'fifty-move': 'Fifty moves passed without a pawn move or capture. The game is drawn.',
  draw: 'Both sides meet the standard draw conditions.',
}

export interface ResultCopy {
  kicker: string
  title: string
  detail: string
}

function colorName(color: Color): string {
  return color === 'w' ? 'White' : 'Black'
}

function otherColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w'
}

/** Turns a finished game into player-facing copy for the result dialog. */
export function getResultCopy(result: GameResult, config: GameConfig): ResultCopy {
  if (result.winner === null) {
    const kicker = DRAW_KICKERS[result.reason] ?? 'Draw'
    return { kicker, title: 'Draw', detail: DRAW_DETAILS[result.reason] ?? DRAW_DETAILS.draw }
  }

  const winnerName = colorName(result.winner)
  const loserName = colorName(otherColor(result.winner))
  const single = config.mode === 'single'
  const title = single ? (result.winner === config.humanColor ? 'You win' : 'Stockfish wins') : `${winnerName} wins`

  if (result.reason === 'checkmate') {
    return { kicker: 'Checkmate', title, detail: `${winnerName} checkmated ${loserName}.` }
  }
  if (result.reason === 'timeout') {
    return { kicker: "Time's up", title, detail: `${loserName} ran out of time. ${winnerName} takes the game.` }
  }
  if (result.reason === 'resignation') {
    return { kicker: 'Resignation', title, detail: `${loserName} resigned the game.` }
  }
  return { kicker: 'Game over', title, detail: `${winnerName} wins.` }
}
