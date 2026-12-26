import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { Chess, type Square } from 'chess.js'
import {
  ANALYSIS_MOVETIME_MS,
  MOVE_QUALITIES,
  QUALITY_LABELS,
  analyzeGame,
  buildAnalysisGame,
  checkmateEvaluation,
  evaluationHeadline,
  evaluationLabel,
  evaluationShare,
  graphValue,
  positionFenAt,
  toWhiteEval,
  type AnalyzedPly,
  type MoveQuality,
  type PositionEval,
} from '../game/analysis'
import { getStockfish, parseUciMove } from '../game/engine'
import { getLevel } from '../game/levels'
import type { MoveRecord } from '../game/rules'
import { timeControlLabel } from '../game/timeControls'
import type { Color, GameConfig, GameResult } from '../game/types'
import { cx } from '../lib/cx'
import { clickSound } from '../settings/sound'
import { Board } from './Board'
import { Button } from './Button'
import { Dialog } from './Dialog'
import {
  ArrowLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  SkipBackIcon,
  SkipForwardIcon,
} from './Icons'
import { PieceIcon } from './PieceIcon'

const engine = getStockfish()

const EMPTY_TARGETS: Map<Square, boolean> = new Map()

const QUALITY_STYLES: Record<MoveQuality, CSSProperties> = {
  best: {
    color: 'var(--accent)',
    borderColor: 'color-mix(in srgb, var(--accent) 45%, transparent)',
    backgroundColor: 'var(--accent-soft)',
  },
  excellent: {
    color: 'var(--text)',
    borderColor: 'color-mix(in srgb, var(--accent) 28%, transparent)',
    backgroundColor: 'color-mix(in srgb, var(--accent) 8%, transparent)',
  },
  good: {
    color: 'var(--muted)',
    borderColor: 'var(--border)',
    backgroundColor: 'var(--surface-2)',
  },
  inaccuracy: {
    color: '#facc15',
    borderColor: 'rgba(234, 179, 8, 0.38)',
    backgroundColor: 'rgba(234, 179, 8, 0.1)',
  },
  mistake: {
    color: '#fb923c',
    borderColor: 'rgba(249, 115, 22, 0.4)',
    backgroundColor: 'rgba(249, 115, 22, 0.11)',
  },
  blunder: {
    color: 'var(--danger)',
    borderColor: 'color-mix(in srgb, var(--danger) 45%, transparent)',
    backgroundColor: 'color-mix(in srgb, var(--danger) 12%, transparent)',
  },
}

type AnalysisStatus = 'analyzing' | 'done' | 'error'

interface AnalysisDialogProps {
  config: GameConfig
  history: MoveRecord[]
  result: GameResult | null
  onClose: () => void
}

function emptyEvals(total: number): Array<PositionEval | null> {
  return Array.from({ length: total }, () => null)
}

function colorName(color: Color): string {
  return color === 'w' ? 'White' : 'Black'
}

export function AnalysisDialog({ config, history, result, onClose }: AnalysisDialogProps) {
  const game = useMemo(() => buildAnalysisGame(history, result), [history, result])
  const total = game.plies.length + 1
  const [evals, setEvals] = useState<Array<PositionEval | null>>(() => emptyEvals(total))
  const [status, setStatus] = useState<AnalysisStatus>('analyzing')
  const [errorMessage, setErrorMessage] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [moveIndex, setMoveIndex] = useState(0)
  const moveListRef = useRef<HTMLDivElement>(null)

  // Evaluate every position in order. Each request resolves before the next is
  // queued, so the engine worker never has to juggle interleaved searches.
  useEffect(() => {
    let cancelled = false

    const run = async () => {
      try {
        await engine.preload()
      } catch (error) {
        if (cancelled) return
        setErrorMessage(error instanceof Error ? error.message : 'The analysis engine could not be started.')
        setStatus('error')
        return
      }
      if (cancelled) return

      for (let position = 0; position < total; position += 1) {
        if (cancelled) return

        let evaluation: PositionEval
        const isFinalCheckmate =
          position === total - 1 && game.result?.reason === 'checkmate' && game.result.winner !== null

        if (isFinalCheckmate && game.result?.winner) {
          evaluation = checkmateEvaluation(game.result.winner)
        } else {
          const fen = positionFenAt(game, position)
          const sideToMove = position === total - 1 ? game.finalTurn : game.plies[position].color
          try {
            const raw = await engine.evaluatePosition({ fen, movetimeMs: ANALYSIS_MOVETIME_MS })
            if (cancelled) return
            evaluation = raw
              ? toWhiteEval(raw, sideToMove)
              : { cp: 0, mate: null, checkmate: false, bestMove: null, depth: 0 }
          } catch (error) {
            if (cancelled) return
            setErrorMessage(error instanceof Error ? error.message : 'The analysis engine stopped unexpectedly.')
            setStatus('error')
            return
          }
        }

        if (cancelled) return
        setEvals((previous) => {
          const next = [...previous]
          next[position] = evaluation
          return next
        })
      }

      if (!cancelled) setStatus('done')
    }

    void run()
    return () => {
      cancelled = true
      engine.cancel()
    }
  }, [attempt, game, total])

  // Arrow keys step through the game; Home/End jump to either end.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setMoveIndex((value) => Math.max(0, value - 1))
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        setMoveIndex((value) => Math.min(total - 1, value + 1))
      } else if (event.key === 'Home') {
        event.preventDefault()
        setMoveIndex(0)
      } else if (event.key === 'End') {
        event.preventDefault()
        setMoveIndex(total - 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [total])

  // Keep the selected move visible when stepping with the keyboard, without
  // scrolling the surrounding dialog or page.
  useEffect(() => {
    if (moveIndex === 0) return
    const list = moveListRef.current
    const row = list?.querySelector<HTMLElement>(`[data-ply="${moveIndex}"]`)
    if (!list || !row) return
    const listRect = list.getBoundingClientRect()
    const rowRect = row.getBoundingClientRect()
    if (rowRect.top < listRect.top) list.scrollTop -= listRect.top - rowRect.top
    else if (rowRect.bottom > listRect.bottom) list.scrollTop += rowRect.bottom - listRect.bottom
  }, [moveIndex])

  const analyzed = useMemo(() => analyzeGame(game, evals), [game, evals])
  const evaluatedCount = useMemo(() => evals.reduce((count, item) => count + (item ? 1 : 0), 0), [evals])
  const counts = useMemo(() => {
    const totals: Record<MoveQuality, number> = { best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 }
    for (const ply of analyzed) {
      if (ply.quality) totals[ply.quality] += 1
    }
    return totals
  }, [analyzed])

  const currentEval = evals[moveIndex] ?? null
  const currentShare = evaluationShare(currentEval)

  const currentPosition = useMemo(() => {
    const fen = positionFenAt(game, moveIndex)
    const chess = new Chess(fen)
    const turn = chess.turn()
    const inCheck = chess.isCheck()
    const lastUci = moveIndex > 0 ? parseUciMove(game.plies[moveIndex - 1].uci) : null
    return {
      board: chess.board(),
      checkSquare: inCheck ? (chess.findPiece({ type: 'k', color: turn })[0] ?? null) : null,
      lastMove: lastUci ? { from: lastUci.from, to: lastUci.to } : null,
    }
  }, [game, moveIndex])

  const currentPly = moveIndex > 0 ? game.plies[moveIndex - 1] : null
  const positionLabel = currentPly
    ? `${currentPly.moveNumber}${currentPly.color === 'w' ? '.' : '…'} ${currentPly.san}`
    : 'Starting position'
  const modeLabel =
    config.mode === 'single'
      ? config.difficulty
        ? getLevel(config.difficulty).name
        : 'Single Player'
      : 'Local Multiplayer'
  const summaryLine = `${modeLabel} · ${timeControlLabel(config.timeControl)} · ${game.plies.length} ${game.plies.length === 1 ? 'move' : 'moves'}`
  const currentHeadline =
    currentEval && evals.length > 0 ? evaluationHeadline(currentEval) : 'Waiting for Stockfish…'
  const turnColor = new Chess(positionFenAt(game, moveIndex)).turn()

  const jumpTo = (index: number) => {
    clickSound()
    setMoveIndex(Math.max(0, Math.min(total - 1, index)))
  }

  const retry = () => {
    setEvals(emptyEvals(total))
    setErrorMessage('')
    setStatus('analyzing')
    setAttempt((value) => value + 1)
  }

  const resultText = result
    ? result.winner
      ? `${colorName(result.winner)} won`
      : 'Draw'
    : 'Game over'

  return (
    <Dialog open onClose={onClose} labelledBy="analysis-title" widthClass="max-w-5xl">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <span className="text-[10px] font-bold uppercase tracking-[0.26em] text-[var(--accent)]">Post-game review</span>
          <h2
            id="analysis-title"
            className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl"
          >
            Game analysis
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
            {summaryLine} <span className="text-[var(--border-strong)]">•</span> {resultText}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close analysis">
          <CloseIcon className="h-4 w-4" />
          <span className="hidden sm:inline">Close</span>
        </Button>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,410px)_minmax(0,1fr)] lg:gap-6">
        <section className="flex min-w-0 flex-col gap-3">
          <div className="rounded-[22px] border border-[var(--border-strong)] bg-[var(--board-frame)] p-2 shadow-[0_24px_60px_-36px_rgba(0,0,0,0.9)]">
            <Board
              board={currentPosition.board}
              orientation="white"
              interactive={false}
              movableColor={null}
              selectedSquare={null}
              targets={EMPTY_TARGETS}
              lastMove={currentPosition.lastMove}
              checkSquare={currentPosition.checkSquare}
              onSquareClick={() => {}}
              onDragStart={() => {}}
              onDropOnSquare={() => {}}
            />
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text)]">
                <PieceIcon color="w" type="k" className="h-5 w-5" />
                White
              </span>
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-mono text-sm font-semibold text-[var(--text)]">
                {evaluationLabel(currentEval)}
              </span>
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text)]">
                Black
                <PieceIcon color="b" type="k" className="h-5 w-5" />
              </span>
            </div>
            <div
              className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#1a2230] ring-1 ring-[var(--border)]"
              role="meter"
              aria-label="Evaluation bar, White's share"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(currentShare * 100)}
            >
              <div
                className="h-full rounded-r-full bg-[#f2f4f7] transition-[width] duration-300 ease-out"
                style={{ width: `${currentShare * 100}%` }}
              />
            </div>
            <p className="mt-2 text-center text-xs font-medium text-[var(--muted)]">{currentHeadline}</p>
            <p className="mt-1 text-center text-[10px] text-[var(--muted)]/80">
              {moveIndex === 0 ? `${colorName(turnColor)} to move` : `${colorName(turnColor)} to move after ${positionLabel}`}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_78%,transparent)] p-2">
            <div className="flex shrink-0 items-center gap-1">
              <Button
                variant="surface"
                size="sm"
                aria-label="First position"
                disabled={moveIndex === 0}
                onClick={() => setMoveIndex(0)}
              >
                <SkipBackIcon className="h-4 w-4" />
              </Button>
              <Button
                variant="surface"
                size="sm"
                aria-label="Previous move"
                disabled={moveIndex === 0}
                onClick={() => setMoveIndex((value) => Math.max(0, value - 1))}
              >
                <ChevronLeftIcon className="h-4 w-4" />
              </Button>
              <Button
                variant="surface"
                size="sm"
                aria-label="Next move"
                disabled={moveIndex >= total - 1}
                onClick={() => setMoveIndex((value) => Math.min(total - 1, value + 1))}
              >
                <ChevronRightIcon className="h-4 w-4" />
              </Button>
              <Button
                variant="surface"
                size="sm"
                aria-label="Last position"
                disabled={moveIndex >= total - 1}
                onClick={() => setMoveIndex(total - 1)}
              >
                <SkipForwardIcon className="h-4 w-4" />
              </Button>
            </div>
            <div className="min-w-0 pr-1 text-right">
              <div className="truncate font-mono text-xs font-semibold text-[var(--text)]">{positionLabel}</div>
              <div className="mt-0.5 text-[10px] text-[var(--muted)]">
                {moveIndex} / {game.plies.length} plies
              </div>
            </div>
          </div>
        </section>

        <section className="flex min-w-0 flex-col gap-3">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)]/50 p-3.5" role="status" aria-live="polite">
            {status === 'error' ? (
              <div role="alert">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[color-mix(in_srgb,var(--danger)_38%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]">
                    !
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[var(--text)]">Analysis stopped</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--muted)]">{errorMessage}</p>
                  </div>
                </div>
                <Button variant="secondary" size="sm" className="mt-3" onClick={retry}>
                  Try analysis again
                </Button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[var(--text)]">
                    {status === 'analyzing' ? (
                      <span
                        className="spinner h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]"
                        aria-hidden="true"
                      />
                    ) : (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)]">
                        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={3} aria-hidden="true">
                          <path d="m5 12.5 4.3 4.3L19 6.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </span>
                    )}
                    <span className="truncate">
                      {status === 'analyzing'
                        ? `Analyzing position ${Math.min(evaluatedCount + 1, total)} of ${total}…`
                        : 'Analysis complete'}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-[var(--muted)]">
                    {evaluatedCount}/{total}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-200 ease-out"
                    style={{ width: `${(evaluatedCount / total) * 100}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-[var(--muted)]">
                  {status === 'analyzing'
                    ? 'Stockfish is evaluating each position at full strength. You can already browse reviewed moves.'
                    : 'Stockfish reviewed every position. Step through the moves or use the arrow keys.'}
                </p>
              </>
            )}
          </div>

          {status === 'done' && (
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6" aria-label="Move quality summary">
              {MOVE_QUALITIES.map((quality) => (
                <div
                  key={quality}
                  className="rounded-xl border bg-[var(--surface-2)] px-1.5 py-1.5 text-center"
                  style={{ borderColor: QUALITY_STYLES[quality].borderColor }}
                >
                  <div className="font-mono text-sm font-semibold" style={{ color: QUALITY_STYLES[quality].color }}>
                    {counts[quality]}
                  </div>
                  <div className="truncate text-[9px] font-bold uppercase tracking-[0.08em] text-[var(--muted)]">
                    {QUALITY_LABELS[quality]}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_78%,transparent)] p-3.5">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text)]">Evaluation graph</h3>
                <p className="mt-0.5 text-[11px] text-[var(--muted)]">White's advantage from White's point of view. Click to jump.</p>
              </div>
              <span className="shrink-0 font-mono text-xs font-semibold text-[var(--text)]">{evaluationLabel(currentEval)}</span>
            </div>
            <EvalChart evals={evals} selected={moveIndex} onSelect={jumpTo} />
          </div>

          <div className="flex min-h-0 flex-col rounded-2xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_78%,transparent)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text)]">Move review</h3>
              <span className="font-mono text-[11px] text-[var(--muted)]">
                {game.plies.length} {game.plies.length === 1 ? 'move' : 'moves'}
              </span>
            </div>

            <div
              ref={moveListRef}
              aria-label="Analyzed moves"
              className="chess-scroll mt-2.5 max-h-[min(42vh,340px)] space-y-0.5 overflow-y-auto pr-1"
            >
              {analyzed.length === 0 ? (
                <div className="flex min-h-24 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] px-4 text-center">
                  <p className="text-sm text-[var(--muted)]">No moves were played.</p>
                  <p className="mt-0.5 text-xs text-[var(--muted)]/70">The engine still evaluated the starting position.</p>
                </div>
              ) : (
                analyzed.map((ply) => (
                  <MoveRow
                    key={ply.ply}
                    ply={ply}
                    selected={moveIndex === ply.ply}
                    onSelect={() => jumpTo(ply.ply)}
                  />
                ))
              )}
            </div>
          </div>
        </section>
      </div>

      <div className="mt-5 flex flex-col-reverse items-stretch gap-3 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11px] leading-relaxed text-[var(--muted)]">
          Scores are from White's side. Positive values favour White; “M” marks a forced mate. Step through each move
          to see the board, its evaluation and the engine's best alternative.
        </p>
        <Button variant="secondary" size="md" onClick={onClose} className="shrink-0">
          <ArrowLeftIcon className="h-4 w-4" />
          Back to result
        </Button>
      </div>
    </Dialog>
  )
}

function MoveRow({
  ply,
  selected,
  onSelect,
}: {
  ply: AnalyzedPly
  selected: boolean
  onSelect: () => void
}) {
  const evalText = ply.evalAfter ? evaluationLabel(ply.evalAfter) : '…'
  const label = ply.quality
    ? `Move ${ply.ply}: ${ply.san}, ${QUALITY_LABELS[ply.quality]}, evaluation ${evalText}`
    : `Move ${ply.ply}: ${ply.san}, not analyzed yet`
  return (
    <button
      type="button"
      data-ply={ply.ply}
      data-quality={ply.quality ?? 'pending'}
      aria-label={label}
      aria-pressed={selected}
      title={
        ply.quality
          ? `${ply.san} was ${QUALITY_LABELS[ply.quality].toLowerCase()}${ply.bestSan ? ` · Engine best: ${ply.bestSan}` : ''}`
          : ply.san
      }
      onClick={onSelect}
      className={cx(
        'grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
        selected
          ? 'border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[var(--accent-soft)]'
          : 'border-transparent hover:bg-[var(--surface-2)]',
      )}
    >
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="w-6 shrink-0 text-right font-mono text-[11px] text-[var(--muted)]">{ply.moveNumber}.</span>
          <PieceIcon color={ply.color} type="p" className="h-4 w-4 shrink-0" />
          <span className="truncate font-mono text-[13px] font-semibold text-[var(--text)]">{ply.san}</span>
        </span>
        <span className="mt-0.5 block truncate pl-[1.875rem] text-[10px] leading-tight text-[var(--muted)]">
          {ply.bestSan ? (
            <>
              Engine best: <span className="font-mono font-semibold text-[var(--text)]/80">{ply.bestSan}</span>
            </>
          ) : (
            'Engine best: waiting…'
          )}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <span className="w-11 text-right font-mono text-[11px] text-[var(--muted)]">{evalText}</span>
        <QualityBadge quality={ply.quality} />
      </span>
    </button>
  )
}

function QualityBadge({ quality }: { quality: MoveQuality | null }) {
  if (!quality) {
    return (
      <span className="inline-flex h-5 items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--muted)]">
        …
      </span>
    )
  }
  return (
    <span
      className="inline-flex h-5 items-center rounded-full border px-2 text-[10px] font-bold uppercase tracking-[0.08em]"
      style={QUALITY_STYLES[quality]}
    >
      {QUALITY_LABELS[quality]}
    </span>
  )
}

function EvalChart({
  evals,
  selected,
  onSelect,
}: {
  evals: Array<PositionEval | null>
  selected: number
  onSelect: (index: number) => void
}) {
  const width = 320
  const height = 132
  const padX = 10
  const padTop = 18
  const padBottom = 18
  const midY = height / 2
  const amplitude = height / 2 - Math.max(padTop, padBottom)
  const total = evals.length
  const xFor = (index: number) => (total <= 1 ? width / 2 : padX + (index / (total - 1)) * (width - 2 * padX))
  const yFor = (index: number) => midY - graphValue(evals[index] ?? null) * amplitude

  const points: Array<{ index: number; x: number; y: number }> = []
  for (let index = 0; index < total; index += 1) {
    if (!evals[index]) break
    points.push({ index, x: xFor(index), y: yFor(index) })
  }

  const linePoints = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
  const areaPoints =
    points.length > 0
      ? `${points[0].x.toFixed(1)},${midY} ${linePoints} ${points[points.length - 1].x.toFixed(1)},${midY}`
      : ''
  const selectedX = xFor(selected)
  const selectedY = yFor(selected)
  const selectedHasEval = Boolean(evals[selected])

  const handleClick = (event: MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || total <= 1) {
      onSelect(0)
      return
    }
    const viewX = ((event.clientX - rect.left) / rect.width) * width
    const ratio = Math.max(0, Math.min(1, (viewX - padX) / (width - 2 * padX)))
    onSelect(Math.round(ratio * (total - 1)))
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="mt-2.5 block h-auto w-full cursor-crosshair touch-pan-y select-none rounded-xl"
      role="img"
      aria-label={`Evaluation graph across ${total} positions. Select a move to view that position.`}
      onClick={handleClick}
    >
      <rect x="0" y="0" width={width} height={height} rx="10" fill="var(--surface-2)" opacity="0.65" />
      {[0.25, 0.5, 0.75].map((fraction) => (
        <line
          key={fraction}
          x1={padX}
          x2={width - padX}
          y1={height * fraction}
          y2={height * fraction}
          stroke="var(--border)"
          strokeDasharray={fraction === 0.5 ? '3 4' : '2 5'}
        />
      ))}
      <text x={padX} y="12" fill="var(--muted)" fontSize="9" fontWeight="700" letterSpacing="0.08em">
        WHITE
      </text>
      <text x={padX} y={height - 5} fill="var(--muted)" fontSize="9" fontWeight="700" letterSpacing="0.08em">
        BLACK
      </text>

      {areaPoints && <polygon points={areaPoints} fill="var(--accent)" opacity="0.14" />}
      {points.length > 1 && (
        <polyline
          points={linePoints}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {points.length <= 24 &&
        points.map((point) => (
          <circle key={point.index} cx={point.x} cy={point.y} r="2.2" fill="var(--accent)" pointerEvents="none" />
        ))}

      <line
        x1={selectedX}
        x2={selectedX}
        y1={padTop - 4}
        y2={height - padBottom + 4}
        stroke="var(--text)"
        strokeOpacity="0.28"
        strokeWidth="1"
        pointerEvents="none"
      />
      {selectedHasEval && (
        <circle
          cx={selectedX}
          cy={selectedY}
          r="4.2"
          fill="var(--text)"
          stroke="var(--accent)"
          strokeWidth="2.2"
          pointerEvents="none"
        />
      )}
    </svg>
  )
}
