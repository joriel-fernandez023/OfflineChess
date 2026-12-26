import type { PieceSymbol } from 'chess.js'
import type { Color } from '../game/types'
import wK from '../assets/pieces/wK.svg'
import wQ from '../assets/pieces/wQ.svg'
import wR from '../assets/pieces/wR.svg'
import wB from '../assets/pieces/wB.svg'
import wN from '../assets/pieces/wN.svg'
import wP from '../assets/pieces/wP.svg'
import bK from '../assets/pieces/bK.svg'
import bQ from '../assets/pieces/bQ.svg'
import bR from '../assets/pieces/bR.svg'
import bB from '../assets/pieces/bB.svg'
import bN from '../assets/pieces/bN.svg'
import bP from '../assets/pieces/bP.svg'

const PIECE_SOURCES: Record<Color, Record<PieceSymbol, string>> = {
  w: { k: wK, q: wQ, r: wR, b: wB, n: wN, p: wP },
  b: { k: bK, q: bQ, r: bR, b: bB, n: bN, p: bP },
}

interface PieceIconProps {
  color: Color
  type: PieceSymbol
  className?: string
  alt?: string
}

export function PieceIcon({ color, type, className, alt = '' }: PieceIconProps) {
  return (
    <img
      src={PIECE_SOURCES[color][type]}
      alt={alt}
      className={className}
      draggable={false}
      decoding="async"
    />
  )
}
