export type Color = 'w' | 'b'

export type GameMode = 'single' | 'local'

export type SideChoice = Color | 'random'

export interface TimeControl {
  /** Whole minutes on each player's clock at the start. */
  minutes: number
  /** Seconds added after a player completes a move. */
  incrementSeconds: number
  /** When true, the game is untimed: no clock runs and nobody can flag. */
  untimed?: boolean
}

export type GameEndReason =
  | 'checkmate'
  | 'stalemate'
  | 'timeout'
  | 'resignation'
  | 'insufficient-material'
  | 'threefold-repetition'
  | 'fifty-move'
  | 'draw'

export interface GameResult {
  winner: Color | null
  reason: GameEndReason
}

export interface GameConfig {
  id: number
  mode: GameMode
  difficulty: string | null
  humanColor: Color
  sideChoice: SideChoice
  timeControl: TimeControl
  /** Optional engine thinking-time cap in milliseconds; null or omitted uses the level's built-in pace. */
  botThinkMs?: number | null
}
