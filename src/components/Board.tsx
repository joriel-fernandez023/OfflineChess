import type { Chess, PieceSymbol, Square } from 'chess.js'
import type { DragEvent } from 'react'
import type { Color } from '../game/types'
import { cx } from '../lib/cx'
import { pieceLabel } from '../lib/pieces'
import { PieceIcon } from './PieceIcon'

export type BoardGrid = ReturnType<Chess['board']>
export type BoardOrientation = 'white' | 'black'

interface BoardProps {
  board: BoardGrid
  orientation: BoardOrientation
  interactive: boolean
  movableColor: Color | null
  selectedSquare: Square | null
  /** Legal destination squares mapped to whether the move captures a piece. */
  targets: Map<Square, boolean>
  lastMove: { from: string; to: string } | null
  checkSquare: Square | null
  onSquareClick: (square: Square) => void
  onDragStart: (square: Square) => void
  onDropOnSquare: (from: Square, to: Square) => void
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const

function isSquare(value: string): value is Square {
  return /^[a-h][1-8]$/.test(value)
}

interface Cell {
  square: Square
  piece: { color: Color; type: PieceSymbol } | null
  light: boolean
  row: number
  col: number
}

function buildCells(board: BoardGrid, orientation: BoardOrientation): Cell[] {
  const cells: Cell[] = []
  // boardRow 0 is rank 8 and boardRow 7 is rank 1 in chess.js. The first
  // display row is the top of the board, so White's view starts with rank 8,
  // while Black's view starts with rank 1. Files run a→h for White and h→a for
  // Black, which puts the chosen side at the bottom.
  const ranks = orientation === 'white' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0]
  const files = orientation === 'white' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0]

  ranks.forEach((boardRow, displayRow) => {
    files.forEach((boardCol, displayCol) => {
      const cell = board[boardRow][boardCol]
      const fileIndex = boardCol
      const rankNumber = 8 - boardRow
      const square = `${FILES[fileIndex]}${rankNumber}` as Square
      cells.push({
        square,
        piece: cell ? { color: cell.color, type: cell.type } : null,
        light: (fileIndex + boardRow) % 2 === 0,
        row: displayRow,
        col: displayCol,
      })
    })
  })

  return cells
}

export function Board({
  board,
  orientation,
  interactive,
  movableColor,
  selectedSquare,
  targets,
  lastMove,
  checkSquare,
  onSquareClick,
  onDragStart,
  onDropOnSquare,
}: BoardProps) {
  const cells = buildCells(board, orientation)

  const handleDragStart = (event: DragEvent<HTMLButtonElement>, square: Square) => {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', square)
    onDragStart(square)
  }

  const handleDrop = (event: DragEvent<HTMLButtonElement>, target: Square) => {
    if (!selectedSquare) return
    event.preventDefault()
    const raw = event.dataTransfer.getData('text/plain') || selectedSquare
    if (isSquare(raw)) onDropOnSquare(raw, target)
  }

  return (
    <div
      role="grid"
      aria-label="Chess board"
      className="board-surface grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-[10px]"
      style={{ gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gridTemplateRows: 'repeat(8, minmax(0, 1fr))' }}
    >
      {cells.map((cell) => {
        const { square, piece, light, row, col } = cell
        const isTarget = targets.has(square)
        const isCaptureTarget = targets.get(square) === true
        const isSelected = selectedSquare === square
        const isLast = lastMove !== null && (lastMove.from === square || lastMove.to === square)
        const isCheck = checkSquare === square
        const isOwnPiece = piece !== null && movableColor !== null && piece.color === movableColor
        const canDrag = interactive && isOwnPiece
        const canClick = interactive && (isOwnPiece || isTarget || selectedSquare !== null)
        const showRank = col === 0
        const showFile = row === 7

        const label = piece
          ? `${pieceLabel(piece.color, piece.type)} on ${square}`
          : `Empty square ${square}`

        return (
          <button
            key={square}
            type="button"
            role="gridcell"
            aria-label={label}
            aria-selected={isSelected}
            aria-disabled={!interactive}
            tabIndex={interactive && (isOwnPiece || isTarget) ? 0 : -1}
            draggable={canDrag}
            onClick={() => {
              if (interactive) onSquareClick(square)
            }}
            onDragStart={(event) => {
              if (!canDrag) {
                event.preventDefault()
                return
              }
              handleDragStart(event, square)
            }}
            onDragOver={(event) => {
              if (selectedSquare) event.preventDefault()
            }}
            onDrop={(event) => handleDrop(event, square)}
            className={cx(
              'relative flex h-full w-full min-h-0 min-w-0 select-none items-center justify-center p-0 outline-none',
              '[-webkit-tap-highlight-color:transparent]',
              canClick ? 'cursor-pointer' : 'cursor-default',
              'focus-visible:z-30 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]',
            )}
            style={{ backgroundColor: light ? 'var(--board-light)' : 'var(--board-dark)' }}
          >
            {isLast && <span className="pointer-events-none absolute inset-0 z-[1] bg-[var(--board-last)]" />}
            {isSelected && (
              <span className="pointer-events-none absolute inset-0 z-[2] bg-[color-mix(in_srgb,var(--accent)_28%,transparent)] shadow-[inset_0_0_0_3px_var(--accent)]" />
            )}
            {isCheck && (
              <span
                className="pointer-events-none absolute inset-0 z-[2]"
                style={{
                  background:
                    'radial-gradient(circle at 50% 50%, rgba(224, 62, 62, 0.82) 0%, rgba(224, 62, 62, 0.38) 42%, rgba(224, 62, 62, 0) 72%)',
                }}
              />
            )}

            {piece && (
              <PieceIcon
                color={piece.color}
                type={piece.type}
                className={cx(
                  'pointer-events-none relative z-10 h-[88%] w-[88%] drop-shadow-[0_2px_2px_rgba(0,0,0,0.28)]',
                  isOwnPiece && interactive && 'transition-transform duration-100 hover:scale-[1.04]',
                )}
              />
            )}

            {isTarget && !isCaptureTarget && (
              <span className="pointer-events-none absolute z-20 h-[26%] w-[26%] rounded-full bg-[color-mix(in_srgb,var(--accent)_72%,black)] shadow-[0_0_0_2px_rgba(255,255,255,0.22)]" />
            )}
            {isTarget && isCaptureTarget && (
              <span className="pointer-events-none absolute inset-[4%] z-20 rounded-full border-[clamp(3px,0.45vw,6px)] border-[color-mix(in_srgb,var(--accent)_78%,black)] opacity-90" />
            )}

            {showRank && (
              <span
                className="pointer-events-none absolute left-[5%] top-[3%] z-30 text-[clamp(8px,1.35vw,12px)] font-bold leading-none"
                style={{ color: light ? 'var(--board-dark)' : 'var(--board-light)', opacity: 0.85 }}
              >
                {square[1]}
              </span>
            )}
            {showFile && (
              <span
                className="pointer-events-none absolute bottom-[3%] right-[6%] z-30 text-[clamp(8px,1.35vw,12px)] font-bold leading-none"
                style={{ color: light ? 'var(--board-dark)' : 'var(--board-light)', opacity: 0.85 }}
              >
                {square[0]}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
