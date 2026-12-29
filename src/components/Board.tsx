import type { Chess, PieceSymbol, Square } from 'chess.js'
import { useEffect, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react'
import type { Color } from '../game/types'
import { cx } from '../lib/cx'
import { pieceLabel } from '../lib/pieces'
import { PieceIcon } from './PieceIcon'

export type BoardGrid = ReturnType<Chess['board']>
export type BoardOrientation = 'white' | 'black'
export type BoardSelectionMode = 'live' | 'premove'

interface BoardProps {
  board: BoardGrid
  orientation: BoardOrientation
  interactive: boolean
  movableColor: Color | null
  /** A second colour whose pieces can be selected (the waiting side's pre-moves). */
  alternateMovableColor?: Color | null
  selectionMode?: BoardSelectionMode
  selectedSquare: Square | null
  /** Legal destination squares mapped to whether the move captures a piece. */
  targets: Map<Square, boolean>
  lastMove: { from: string; to: string } | null
  checkSquare: Square | null
  /** Armed pre-move, highlighted separately from an in-progress selection. */
  preMove?: { from: string; to: string } | null
  /** Changes whenever the position or orientation changes so annotations reset. */
  positionKey?: string
  onSquareClick: (square: Square) => void
  onDragStart: (square: Square) => void
  onDropOnSquare: (from: Square, to: Square) => void
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const
const ARROW_GREEN = '#22c55e'
const ARROW_OUTLINE = 'rgba(0, 0, 0, 0.58)'

function isSquare(value: string): value is Square {
  return /^[a-h][1-8]$/.test(value)
}

interface Point {
  x: number
  y: number
}

interface BoardArrow {
  from: Square
  to: Square
}

interface RightDrag {
  pointerId: number
  from: Square
  start: Point
  pointer: Point
  hover: Square | null
}

function arrowGeometry(from: Point, to: Point): { x1: number; y1: number; x2: number; y2: number; head: string } | null {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  if (length < 0.12) return null

  const ux = dx / length
  const uy = dy / length
  const tailInset = Math.min(0.16, length * 0.18)
  const tipInset = Math.min(0.06, length * 0.08)
  const usable = length - tailInset - tipInset
  if (usable < 0.12) return null

  const tail = { x: from.x + ux * tailInset, y: from.y + uy * tailInset }
  const tip = { x: to.x - ux * tipInset, y: to.y - uy * tipInset }
  const headLength = Math.min(0.34, usable * 0.52)
  const headWidth = headLength * 0.78
  const base = { x: tip.x - ux * headLength, y: tip.y - uy * headLength }
  const px = -uy
  const py = ux
  const left = { x: base.x + px * (headWidth / 2), y: base.y + py * (headWidth / 2) }
  const right = { x: base.x - px * (headWidth / 2), y: base.y - py * (headWidth / 2) }

  return {
    x1: tail.x,
    y1: tail.y,
    x2: base.x + ux * 0.02,
    y2: base.y + uy * 0.02,
    head: `${tip.x},${tip.y} ${left.x},${left.y} ${right.x},${right.y}`,
  }
}

function ArrowShape({
  geometry,
  preview = false,
  arrowKey,
}: {
  geometry: { x1: number; y1: number; x2: number; y2: number; head: string }
  preview?: boolean
  arrowKey?: string
}) {
  return (
    <g data-arrow={preview ? undefined : arrowKey} data-arrow-preview={preview ? 'true' : undefined} opacity={preview ? 0.72 : 1}>
      <line
        x1={geometry.x1}
        y1={geometry.y1}
        x2={geometry.x2}
        y2={geometry.y2}
        stroke={ARROW_OUTLINE}
        strokeWidth={0.17}
        strokeLinecap="round"
      />
      <polygon
        points={geometry.head}
        fill={ARROW_GREEN}
        stroke={ARROW_OUTLINE}
        strokeWidth={0.07}
        strokeLinejoin="round"
      />
      <line
        x1={geometry.x1}
        y1={geometry.y1}
        x2={geometry.x2}
        y2={geometry.y2}
        stroke={ARROW_GREEN}
        strokeWidth={0.105}
        strokeLinecap="round"
      />
    </g>
  )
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

interface BoardSurfaceProps extends BoardProps {
  cells: Cell[]
}

/**
 * The board surface is keyed by the current position and orientation, so a
 * move, a flip, a review step or a new game remounts it and drops every manual
 * annotation and in-progress drag.
 */
export function Board(props: BoardProps) {
  const cells = buildCells(props.board, props.orientation)
  const boardSignature = cells.map((cell) => (cell.piece ? `${cell.piece.color}${cell.piece.type}` : '--')).join('')
  const signature = `${props.positionKey ?? boardSignature}:${props.orientation}`
  return <BoardSurface key={signature} {...props} cells={cells} />
}

function BoardSurface({
  cells,
  interactive,
  movableColor,
  alternateMovableColor = null,
  selectionMode = 'live',
  selectedSquare,
  targets,
  lastMove,
  checkSquare,
  preMove = null,
  onSquareClick,
  onDragStart,
  onDropOnSquare,
}: BoardSurfaceProps) {
  const gridRef = useRef<HTMLDivElement>(null)
  const rightDragRef = useRef<RightDrag | null>(null)
  const [rightDrag, setRightDragState] = useState<RightDrag | null>(null)
  const [arrows, setArrows] = useState<BoardArrow[]>([])

  const isPreMoveSelection = selectionMode === 'premove' && selectedSquare !== null

  const centers = new Map<Square, Point>()
  for (const cell of cells) centers.set(cell.square, { x: cell.col + 0.5, y: cell.row + 0.5 })

  const setRightDrag = (next: RightDrag | null) => {
    rightDragRef.current = next
    setRightDragState(next)
  }

  const pointerToBoardPoint = (clientX: number, clientY: number): Point | null => {
    const rect = gridRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return null
    return {
      x: ((clientX - rect.left) / rect.width) * 8,
      y: ((clientY - rect.top) / rect.height) * 8,
    }
  }

  const squareAtPoint = (clientX: number, clientY: number): Square | null => {
    const rect = gridRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return null
    const x = clientX - rect.left
    const y = clientY - rect.top
    if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null
    const col = Math.min(7, Math.max(0, Math.floor((x / rect.width) * 8)))
    const row = Math.min(7, Math.max(0, Math.floor((y / rect.height) * 8)))
    return cells[row * 8 + col]?.square ?? null
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (rightDragRef.current) setRightDrag(null)
      setArrows((current) => (current.length > 0 ? [] : current))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const handleRightPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 2) return
    const from = squareAtPoint(event.clientX, event.clientY)
    const point = pointerToBoardPoint(event.clientX, event.clientY)
    if (!from || !point) return
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    setRightDrag({
      pointerId: event.pointerId,
      from,
      start: point,
      pointer: point,
      hover: from,
    })
  }

  const handleRightPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = rightDragRef.current
    if (!current || current.pointerId !== event.pointerId) return
    event.preventDefault()
    const point = pointerToBoardPoint(event.clientX, event.clientY)
    if (!point) return
    setRightDrag({
      ...current,
      pointer: point,
      hover: squareAtPoint(event.clientX, event.clientY),
    })
  }

  const finishRightDrag = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const current = rightDragRef.current
    if (!current || current.pointerId !== event.pointerId) return
    setRightDrag(null)
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (cancelled) return

    const target = squareAtPoint(event.clientX, event.clientY)
    if (!target) return

    if (target === current.from) {
      // A right-click without dragging clears every annotation.
      setArrows([])
      return
    }

    setArrows((previous) => [
      ...previous.filter((arrow) => !(arrow.from === current.from && arrow.to === target)),
      { from: current.from, to: target },
    ])
  }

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

  const previewGeometry =
    rightDrag !== null && centers.has(rightDrag.from) && Math.hypot(rightDrag.pointer.x - rightDrag.start.x, rightDrag.pointer.y - rightDrag.start.y) >= 0.18
      ? arrowGeometry(centers.get(rightDrag.from) as Point, rightDrag.pointer)
      : null

  return (
    <div
      ref={gridRef}
      role="grid"
      aria-label="Chess board"
      data-selection-mode={selectionMode}
      className="board-surface relative grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-[10px]"
      style={{ gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gridTemplateRows: 'repeat(8, minmax(0, 1fr))' }}
      onPointerDown={handleRightPointerDown}
      onPointerMove={handleRightPointerMove}
      onPointerUp={(event) => finishRightDrag(event, false)}
      onPointerCancel={(event) => finishRightDrag(event, true)}
      onContextMenu={(event) => event.preventDefault()}
    >
      {cells.map((cell) => {
        const { square, piece, light, row, col } = cell
        const isTarget = targets.has(square)
        const isCaptureTarget = targets.get(square) === true
        const isSelected = selectedSquare === square
        const isLast = lastMove !== null && (lastMove.from === square || lastMove.to === square)
        const isCheck = checkSquare === square
        const isOwnPiece =
          piece !== null &&
          ((movableColor !== null && piece.color === movableColor) ||
            (alternateMovableColor !== null && piece.color === alternateMovableColor))
        const isPreMoveFrom = preMove !== null && preMove.from === square
        const isPreMoveTo = preMove !== null && preMove.to === square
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
            data-square={square}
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
            {isSelected &&
              (isPreMoveSelection ? (
                <span className="pointer-events-none absolute inset-[8%] z-[2] rounded-md border-2 border-dashed border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_18%,transparent)]" />
              ) : (
                <span className="pointer-events-none absolute inset-0 z-[2] bg-[color-mix(in_srgb,var(--accent)_28%,transparent)] shadow-[inset_0_0_0_3px_var(--accent)]" />
              ))}
            {isPreMoveFrom && (
              <span className="pointer-events-none absolute inset-[7%] z-[2] rounded-md border-2 border-dashed border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]" />
            )}
            {isPreMoveTo && (
              <span className="pointer-events-none absolute inset-[12%] z-[2] rounded-full border-2 border-dashed border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_16%,transparent)]" />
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

            {isTarget && !isCaptureTarget && !isPreMoveSelection && (
              <span className="pointer-events-none absolute z-20 h-[26%] w-[26%] rounded-full bg-[color-mix(in_srgb,var(--accent)_72%,black)] shadow-[0_0_0_2px_rgba(255,255,255,0.22)]" />
            )}
            {isTarget && !isCaptureTarget && isPreMoveSelection && (
              <span className="pointer-events-none absolute z-20 h-[27%] w-[27%] rounded-full border-2 border-dashed border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_35%,transparent)]" />
            )}
            {isTarget && isCaptureTarget && (
              <span
                className={cx(
                  'pointer-events-none absolute inset-[4%] z-20 rounded-full border-[clamp(3px,0.45vw,6px)] border-[color-mix(in_srgb,var(--accent)_78%,black)] opacity-90',
                  isPreMoveSelection && 'border-dashed border-[var(--accent)] opacity-100',
                )}
              />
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

      <svg
        viewBox="0 0 8 8"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-40 h-full w-full overflow-hidden"
      >
        {arrows.map((arrow) => {
          const from = centers.get(arrow.from)
          const to = centers.get(arrow.to)
          if (!from || !to) return null
          const geometry = arrowGeometry(from, to)
          if (!geometry) return null
          return <ArrowShape key={`${arrow.from}-${arrow.to}`} geometry={geometry} arrowKey={`${arrow.from}-${arrow.to}`} />
        })}
        {previewGeometry && <ArrowShape geometry={previewGeometry} preview />}
      </svg>
    </div>
  )
}
