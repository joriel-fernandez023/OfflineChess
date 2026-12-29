import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Move, type Square } from 'chess.js'
import { applyMoveToClock, createClock, freezeClock, remainingFor, type ChessClock } from '../game/clock'
import { engineMoveToCoordinates, boardOrientationFor, getStockfish, type PromotionPiece } from '../game/engine'
import { computeThinkBudget, formatThinkTime, getLevel, resolveThinkCap } from '../game/levels'
import { buildPreMoveTargets, isMoveCapture, preMoveMoves, type PreMove } from '../game/premove'
import { getResultCopy } from '../game/resultCopy'
import { buildSnapshot, initialSnapshot, type GameSnapshot } from '../game/rules'
import { TIME_PRESETS, isUntimed, timeControlKey, timeControlLabel } from '../game/timeControls'
import type { Color, GameConfig, GameResult } from '../game/types'
import { cx } from '../lib/cx'
import { capturedValue } from '../lib/pieces'
import { clickSound, sound } from '../settings/sound'
import { AnalysisDialog } from '../components/AnalysisDialog'
import { Board, type BoardOrientation } from '../components/Board'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import {
  AlertIcon,
  AnalysisIcon,
  ArrowLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  CpuIcon,
  CrownIcon,
  FlagIcon,
  InfinityIcon,
  RotateIcon,
} from '../components/Icons'
import { PieceIcon } from '../components/PieceIcon'
import { PlayerBar } from '../components/PlayerBar'

const engine = getStockfish()

const EMPTY_TARGETS: Map<Square, boolean> = new Map()

interface GameScreenProps {
  config: GameConfig
  onRematch: () => void
  onChangeSetup: () => void
  onExitToMenu: () => void
}

type SelectionMode = 'live' | 'premove'

interface PromotionRequest {
  from: Square
  to: Square
  mode: SelectionMode
  color: Color
}

const PROMOTION_OPTIONS: Array<{ piece: PromotionPiece; label: string }> = [
  { piece: 'q', label: 'Queen' },
  { piece: 'r', label: 'Rook' },
  { piece: 'b', label: 'Bishop' },
  { piece: 'n', label: 'Knight' },
]

function colorName(color: Color): string {
  return color === 'w' ? 'White' : 'Black'
}

function otherColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w'
}

function playMoveCues(move: Move, next: GameSnapshot): void {
  if (next.result?.reason === 'checkmate') {
    sound.play('checkmate')
    return
  }

  const isCastle = move.isKingsideCastle() || move.isQueensideCastle()
  if (isCastle) sound.play('castle')
  else if (isMoveCapture(move)) sound.play('capture')
  else sound.play('move')

  if (next.inCheck) {
    sound.play('check', isCastle ? 260 : 150)
  }
}

function presentTimeCategory(config: GameConfig): string {
  const key = timeControlKey(config.timeControl)
  return TIME_PRESETS.find((preset) => preset.id === key)?.category ?? 'Custom'
}

export function GameScreen({ config, onRematch, onChangeSetup, onExitToMenu }: GameScreenProps) {
  const untimed = isUntimed(config.timeControl)
  const incrementMs = untimed ? 0 : config.timeControl.incrementSeconds * 1000
  // Untimed games use an unreachable clock so turn tracking keeps working
  // while flag fall, low-time warnings and ticking are all bypassed.
  const initialMs = untimed ? Number.POSITIVE_INFINITY : config.timeControl.minutes * 60_000
  const isSingle = config.mode === 'single'
  const level = config.difficulty ? getLevel(config.difficulty) : null
  const configuredThinkMs = level ? resolveThinkCap(level, config.botThinkMs) : 0

  const [chess] = useState(() => new Chess())

  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => initialSnapshot())
  const snapshotRef = useRef(snapshot)
  const [positionHistory, setPositionHistory] = useState<GameSnapshot[]>(() => [snapshot])
  const [clock, setClock] = useState<ChessClock>(() => createClock(initialMs, Date.now()))
  const clockRef = useRef(clock)

  const commitSnapshot = useCallback((next: GameSnapshot) => {
    snapshotRef.current = next
    setSnapshot(next)
  }, [])

  const commitClock = useCallback((next: ChessClock) => {
    clockRef.current = next
    setClock(next)
  }, [])

  const [selected, setSelected] = useState<Square | null>(null)
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('live')
  const [legalTargets, setLegalTargets] = useState<Map<Square, boolean>>(() => new Map())
  const [pendingPromotion, setPendingPromotion] = useState<PromotionRequest | null>(null)
  const [preMove, setPreMoveState] = useState<PreMove | null>(null)
  const preMoveRef = useRef<PreMove | null>(null)
  const [preMoveNotice, setPreMoveNotice] = useState<string | null>(null)
  const [reviewPly, setReviewPly] = useState<number | null>(null)
  const [thinking, setThinking] = useState(() => config.mode === 'single' && config.humanColor === 'b')
  const [engineError, setEngineError] = useState<string | null>(null)
  const [engineAttempt, setEngineAttempt] = useState(0)
  const [resignDialog, setResignDialog] = useState(false)
  const [leaveDialog, setLeaveDialog] = useState(false)
  const [resultVisible, setResultVisible] = useState(false)
  const [analysisOpen, setAnalysisOpen] = useState(false)

  const isReviewing = reviewPly !== null
  const viewingPly = isReviewing ? Math.min(reviewPly, snapshot.ply) : snapshot.ply
  const viewSnapshot = isReviewing
    ? (positionHistory[viewingPly] ?? positionHistory[positionHistory.length - 1] ?? snapshot)
    : snapshot

  // Single Player: the human's chosen colour is always at the bottom.
  // Local Multiplayer: the board auto-flips so the side to move is at the
  // bottom. White starts at the bottom; after White's move Black is at the
  // bottom, and after Black's reply White is at the bottom again. Reviewing
  // keeps the live orientation so stepping through moves does not flip the board.
  const orientation: BoardOrientation = boardOrientationFor(isSingle ? config.humanColor : snapshot.turn)
  const isHumanTurn = !isSingle || snapshot.turn === config.humanColor
  const waitingColor: Color | null = isSingle
    ? snapshot.turn === config.humanColor
      ? null
      : config.humanColor
    : otherColor(snapshot.turn)
  const engineFailed = engineError !== null
  const aiThinking =
    isSingle &&
    snapshot.status === 'playing' &&
    !isHumanTurn &&
    thinking &&
    !engineFailed

  const canLiveInteract =
    snapshot.status === 'playing' && isHumanTurn && pendingPromotion === null && !engineFailed && !resultVisible && !isReviewing
  const canPreMove =
    snapshot.status === 'playing' &&
    waitingColor !== null &&
    pendingPromotion === null &&
    !engineFailed &&
    !resultVisible &&
    !isReviewing
  const canInteract = canLiveInteract || canPreMove

  const clearSelection = useCallback(() => {
    setSelected(null)
    setLegalTargets(new Map())
    setSelectionMode('live')
  }, [])

  const clearPreMove = useCallback(() => {
    preMoveRef.current = null
    setPreMoveState(null)
  }, [])

  const armPreMove = useCallback((next: PreMove) => {
    preMoveRef.current = next
    setPreMoveState(next)
    setPreMoveNotice(null)
  }, [])

  const selectSquare = useCallback(
    (square: Square, mode: SelectionMode, previewColor?: Color) => {
      const next = new Map<Square, boolean>()
      if (mode === 'premove') {
        if (!previewColor) return
        for (const [target, capture] of buildPreMoveTargets(chess, previewColor, square)) {
          next.set(target, capture)
        }
      } else {
        for (const move of chess.moves({ square, verbose: true })) {
          next.set(move.to, (next.get(move.to) ?? false) || isMoveCapture(move))
        }
      }
      setSelectionMode(mode)
      setSelected(square)
      setLegalTargets(next)
    },
    [chess],
  )

  const endGame = useCallback(
    (result: GameResult, forcedClock?: ChessClock) => {
      const current = snapshotRef.current
      if (current.status !== 'playing') return
      const finalClock = forcedClock ?? freezeClock(clockRef.current, Date.now())
      commitClock(finalClock)
      commitSnapshot({ ...current, status: 'over', result })
      clearSelection()
      clearPreMove()
      setPreMoveNotice(null)
      setPendingPromotion(null)
      setReviewPly(null)
      setThinking(false)
      setResignDialog(false)
      setLeaveDialog(false)
    },
    [clearPreMove, clearSelection, commitClock, commitSnapshot],
  )

  const attemptMoveRef = useRef<(from: string, to: string, promotion?: PromotionPiece) => boolean>(() => false)
  const attemptMove = useCallback(
    (from: string, to: string, promotion?: PromotionPiece): boolean => {
      const current = snapshotRef.current
      if (current.status !== 'playing') return false

      const at = Date.now()
      const movedClock = applyMoveToClock(clockRef.current, current.turn, at, incrementMs)

      if (movedClock.flagged) {
        endGame({ winner: otherColor(current.turn), reason: 'timeout' }, movedClock.clock)
        return false
      }

      let move: Move
      try {
        move = chess.move(promotion ? { from, to, promotion } : { from, to })
      } catch {
        return false
      }
      if (!move) return false

      const nextSnapshot = buildSnapshot(chess, move)
      const nextClock = nextSnapshot.result ? freezeClock(movedClock.clock, at) : movedClock.clock

      commitClock(nextClock)
      commitSnapshot(nextSnapshot)
      setPositionHistory((history) => [...history, nextSnapshot])
      clearSelection()
      setPendingPromotion(null)
      playMoveCues(move, nextSnapshot)

      if (nextSnapshot.status === 'over') {
        clearPreMove()
        setPreMoveNotice(null)
        setReviewPly(null)
        setResignDialog(false)
        setLeaveDialog(false)
        setThinking(false)
      } else {
        setThinking(isSingle && nextSnapshot.turn !== config.humanColor)

        // A queued pre-move belongs to the side that was waiting. Once its turn
        // arrives, validate it against the real position and play it at once.
        const queued = preMoveRef.current
        if (queued && queued.color === nextSnapshot.turn) {
          clearPreMove()
          setPreMoveNotice(null)
          const applied = attemptMoveRef.current(queued.from, queued.to, queued.promotion)
          if (!applied && snapshotRef.current.status === 'playing') {
            setPreMoveNotice('Pre-move cleared — it was no longer legal.')
          }
        }
      }
      return true
    },
    [chess, clearPreMove, clearSelection, commitClock, commitSnapshot, config.humanColor, endGame, incrementMs, isSingle],
  )

  useEffect(() => {
    attemptMoveRef.current = attemptMove
  }, [attemptMove])

  // Flag fall: check the active clock frequently. Remaining time is always derived
  // from timestamps, so throttled timers in background tabs cannot add time.
  useEffect(() => {
    if (untimed || snapshot.status !== 'playing') return
    const id = window.setInterval(() => {
      const currentClock = clockRef.current
      const active = currentClock.active
      if (!active) return
      const now = Date.now()
      if (remainingFor(currentClock, active, now) > 0) return
      const frozen = freezeClock(currentClock, now)
      frozen[active] = 0
      endGame({ winner: otherColor(active), reason: 'timeout' }, frozen)
    }, 50)
    return () => window.clearInterval(id)
  }, [snapshot.status, endGame, untimed])

  // Engine turn.
  useEffect(() => {
    if (!isSingle || !level || snapshot.status !== 'playing') return
    if (config.humanColor && snapshot.turn === config.humanColor) return

    let cancelled = false

    const budgetMs = untimed
      ? configuredThinkMs
      : computeThinkBudget(
          level,
          remainingFor(clockRef.current, snapshot.turn, Date.now()),
          incrementMs,
          config.botThinkMs ?? null,
        )

    engine
      .chooseMove({
        fen: snapshot.fen,
        profile: level.profile,
        budgetMs,
        // An explicitly chosen thinking time searches for the full budget on
        // every level; the default keeps each level's built-in depth pacing.
        useDepthCap: config.botThinkMs === null || config.botThinkMs === undefined,
      })
      .then((move) => {
        if (cancelled) return
        setThinking(false)
        if (!move) {
          if (snapshotRef.current.status === 'playing') {
            setEngineError('The engine could not find a move. Try again.')
          }
          return
        }
        const coordinates = engineMoveToCoordinates(move)
        const applied = attemptMove(coordinates.from, coordinates.to, coordinates.promotion)
        if (!applied && snapshotRef.current.status === 'playing') {
          setEngineError('The engine returned an unexpected move. Try again.')
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setThinking(false)
        setEngineError(error instanceof Error ? error.message : 'The chess engine is unavailable.')
      })

    return () => {
      cancelled = true
      engine.cancel()
    }
  }, [
    attemptMove,
    config.botThinkMs,
    config.humanColor,
    configuredThinkMs,
    engineAttempt,
    incrementMs,
    isSingle,
    level,
    snapshot.fen,
    snapshot.status,
    snapshot.turn,
    untimed,
  ])

  // Reveal the result dialog after a short pause so the final position can be seen.
  useEffect(() => {
    if (!snapshot.result || snapshot.status !== 'over') return
    const delay = snapshot.result.reason === 'checkmate' ? 950 : 500
    const id = window.setTimeout(() => setResultVisible(true), delay)
    return () => window.clearTimeout(id)
  }, [snapshot.result, snapshot.status])

  // Clear a transient pre-move notice after a few seconds.
  useEffect(() => {
    if (!preMoveNotice) return
    const id = window.setTimeout(() => setPreMoveNotice(null), 5000)
    return () => window.clearTimeout(id)
  }, [preMoveNotice])

  const goToPrevious = useCallback(() => {
    clearSelection()
    setReviewPly((current) => {
      const live = snapshotRef.current.ply
      if (live === 0) return null
      const viewed = current === null ? live : Math.min(current, live)
      return Math.max(0, viewed - 1)
    })
  }, [clearSelection])

  const goToNext = useCallback(() => {
    clearSelection()
    setReviewPly((current) => {
      if (current === null) return null
      const live = snapshotRef.current.ply
      const next = Math.min(current, live) + 1
      return next >= live ? null : next
    })
  }, [clearSelection])

  const goToLive = useCallback(() => {
    clearSelection()
    setReviewPly(null)
  }, [clearSelection])

  // Escape closes dialogs, cancels a selection or pre-move, and returns to live;
  // Left / Right step through the stored positions without ever undoing a move.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }

      if (event.key === 'Escape') {
        if (pendingPromotion) {
          setPendingPromotion(null)
          clearSelection()
        } else if (resignDialog) {
          setResignDialog(false)
        } else if (leaveDialog) {
          setLeaveDialog(false)
        } else if (!resultVisible && !analysisOpen) {
          clearSelection()
          if (preMoveRef.current) {
            clearPreMove()
            setPreMoveNotice(null)
          }
          setReviewPly(null)
        }
        return
      }

      if (pendingPromotion || resignDialog || leaveDialog || resultVisible || analysisOpen) return
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        goToPrevious()
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        goToNext()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    analysisOpen,
    clearPreMove,
    clearSelection,
    goToNext,
    goToPrevious,
    leaveDialog,
    pendingPromotion,
    resignDialog,
    resultVisible,
  ])

  const cancelArmedPreMove = () => {
    clearPreMove()
    setPreMoveNotice(null)
    clearSelection()
  }

  const modeForPiece = (piece: { color: Color } | null | undefined): SelectionMode | null => {
    if (!piece) return null
    if (canLiveInteract && piece.color === snapshot.turn) return 'live'
    if (canPreMove && waitingColor !== null && piece.color === waitingColor) return 'premove'
    return null
  }

  const requestMove = (from: Square, to: Square, mode: SelectionMode) => {
    let options: Move[]
    if (mode === 'premove') {
      if (!waitingColor) return
      options = preMoveMoves(chess, waitingColor, from).filter((move) => move.to === to)
    } else {
      options = chess.moves({ square: from, verbose: true }).filter((move) => move.to === to)
    }
    if (options.length === 0) return

    if (options.some((move) => move.isPromotion())) {
      selectSquare(from, mode, mode === 'premove' ? (waitingColor ?? undefined) : undefined)
      setPendingPromotion({
        from,
        to,
        mode,
        color: mode === 'premove' ? (waitingColor as Color) : snapshot.turn,
      })
      return
    }

    if (mode === 'premove') {
      if (!waitingColor) return
      armPreMove({ from, to, color: waitingColor })
      clearSelection()
      return
    }
    attemptMove(from, to)
  }

  const handleSquareClick = (square: Square) => {
    if (!canInteract) return
    const piece = chess.get(square)

    if (selected) {
      if (square === selected) {
        clearSelection()
        return
      }
      if (legalTargets.has(square)) {
        requestMove(selected, square, selectionMode)
        return
      }
      const nextMode = modeForPiece(piece)
      if (nextMode) {
        selectSquare(square, nextMode, nextMode === 'premove' ? (waitingColor ?? undefined) : undefined)
        return
      }
      clearSelection()
      return
    }

    if (preMove && preMove.from === square) {
      cancelArmedPreMove()
      return
    }

    const mode = modeForPiece(piece)
    if (mode) selectSquare(square, mode, mode === 'premove' ? (waitingColor ?? undefined) : undefined)
  }

  const handleDragStart = (square: Square) => {
    if (!canInteract) return
    const piece = chess.get(square)
    const mode = modeForPiece(piece)
    if (mode) selectSquare(square, mode, mode === 'premove' ? (waitingColor ?? undefined) : undefined)
  }

  const handleDropOnSquare = (from: Square, to: Square) => {
    if (!canInteract) return
    if (from === to) {
      clearSelection()
      return
    }
    const piece = chess.get(from)
    const mode = modeForPiece(piece) ?? selectionMode
    requestMove(from, to, mode)
  }

  const handlePromotion = (piece: PromotionPiece) => {
    if (!pendingPromotion) return
    const { from, to, mode, color } = pendingPromotion
    setPendingPromotion(null)

    if (mode === 'premove') {
      clearSelection()
      if (snapshotRef.current.status !== 'playing') return
      // The opponent moved while the picker was open; play it live if it is now
      // this side's turn, otherwise keep it queued as the pre-move.
      if (snapshotRef.current.turn === color) {
        const applied = attemptMove(from, to, piece)
        if (!applied) clearSelection()
        return
      }
      armPreMove({ from, to, color, promotion: piece })
      return
    }

    const applied = attemptMove(from, to, piece)
    if (!applied) clearSelection()
  }

  const handleResign = (color: Color) => {
    endGame({ winner: otherColor(color), reason: 'resignation' })
  }

  const handleLeave = () => {
    if (snapshot.status === 'playing') {
      setLeaveDialog(true)
    } else {
      onExitToMenu()
    }
  }

  const handleRetryEngine = () => {
    setEngineError(null)
    setThinking(true)
    engine
      .preload()
      .then(() => {
        setEngineAttempt((value) => value + 1)
      })
      .catch((error: unknown) => {
        setThinking(false)
        setEngineError(error instanceof Error ? error.message : 'The chess engine could not be started.')
      })
  }

  const movePairs = useMemo(() => {
    const pairs: Array<{ number: number; white?: string; black?: string }> = []
    for (let index = 0; index < viewSnapshot.history.length; index += 2) {
      pairs.push({
        number: index / 2 + 1,
        white: viewSnapshot.history[index]?.san,
        black: viewSnapshot.history[index + 1]?.san,
      })
    }
    return pairs
  }, [viewSnapshot.history])

  const movesListRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const list = movesListRef.current
    if (list) list.scrollTop = list.scrollHeight
  }, [viewingPly])

  const result = snapshot.result
  const resultCopy = result ? getResultCopy(result, config) : null

  const playerFor = (color: Color) => {
    let name: string
    let subtitle: string
    let avatar: 'user' | 'cpu' | 'king'
    const isEngine = isSingle && color !== config.humanColor
    let isThinkingForColor = false

    if (isSingle) {
      if (isEngine) {
        name = 'Stockfish'
        subtitle = level?.name ?? 'Engine'
        avatar = 'cpu'
        isThinkingForColor = aiThinking
      } else {
        name = 'You'
        subtitle = `Playing ${colorName(color)}`
        avatar = 'user'
      }
    } else {
      name = colorName(color)
      subtitle = 'Local player'
      avatar = 'king'
    }

    const opponentCaptured = viewSnapshot.capturedBy[otherColor(color)]
    const advantage = capturedValue(viewSnapshot.capturedBy[color]) - capturedValue(opponentCaptured)

    return {
      name,
      subtitle,
      avatar,
      isEngine,
      thinking: isThinkingForColor,
      active: clock.active === color,
      clock,
      captured: viewSnapshot.capturedBy[color],
      materialAdvantage: advantage,
    }
  }

  const topColor: Color = orientation === 'white' ? 'b' : 'w'
  const bottomColor: Color = otherColor(topColor)
  const topPlayer = playerFor(topColor)
  const bottomPlayer = playerFor(bottomColor)
  const timeCategory = presentTimeCategory(config)
  const clockStartedCaption =
    snapshot.status === 'playing'
      ? snapshot.turn === 'w'
        ? 'White to move'
        : 'Black to move'
      : 'Game over'

  const statusTone =
    snapshot.status === 'over'
      ? 'neutral'
      : engineFailed
        ? 'danger'
        : aiThinking
          ? 'accent'
          : snapshot.inCheck
            ? 'danger'
            : isHumanTurn
              ? 'accent'
              : 'neutral'

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="mx-auto grid w-full max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-3 sm:px-6 sm:py-4">
        <div className="justify-self-start">
          <Button variant="ghost" size="sm" onClick={handleLeave} aria-label="Leave the game and return to the menu">
            <ArrowLeftIcon className="h-4 w-4" />
            <span className="hidden xs:inline sm:inline">Menu</span>
          </Button>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.24em] text-[var(--muted)] sm:text-[11px]">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            <PieceIcon color="w" type="n" className="h-5.5 w-5.5" />
          </span>
          <span className="hidden sm:inline">Offline Chess</span>
        </div>
        <div className="flex items-center justify-end gap-2 text-[11px] font-semibold text-[var(--muted)]">
          <span className="hidden items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 sm:inline-flex">
            {untimed ? <InfinityIcon className="h-3.5 w-3.5" /> : <ClockIcon className="h-3.5 w-3.5" />}
            {timeControlLabel(config.timeControl)}
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center gap-5 px-3.5 pb-8 sm:px-6 lg:flex-row lg:items-start lg:justify-center lg:gap-8">
        <section className="flex w-full max-w-[640px] flex-col gap-2.5 lg:w-[min(66vh,640px)] lg:max-w-none lg:shrink-0">
          <PlayerBar side={topColor} {...topPlayer} untimed={untimed} />
          <div className="rounded-[22px] border border-[var(--border-strong)] bg-[var(--board-frame)] p-2 shadow-[0_34px_80px_-34px_rgba(0,0,0,0.85)] sm:p-2.5">
            <Board
              board={viewSnapshot.board}
              orientation={orientation}
              interactive={canInteract}
              movableColor={canLiveInteract ? snapshot.turn : null}
              alternateMovableColor={canPreMove ? waitingColor : null}
              selectionMode={selectionMode}
              selectedSquare={selected}
              targets={canInteract ? legalTargets : EMPTY_TARGETS}
              lastMove={viewSnapshot.lastMove}
              checkSquare={viewSnapshot.checkSquare}
              preMove={preMove}
              positionKey={`${viewSnapshot.fen}:${viewSnapshot.ply}`}
              onSquareClick={handleSquareClick}
              onDragStart={handleDragStart}
              onDropOnSquare={handleDropOnSquare}
            />
          </div>

          {preMove ? (
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[color-mix(in_srgb,var(--accent)_38%,transparent)] bg-[var(--accent-soft)] px-3 py-2"
              aria-live="polite"
              data-premove="queued"
            >
              <span className="text-xs font-semibold text-[var(--text)]">
                Pre-move queued:{' '}
                <span className="font-mono text-[var(--accent)]">
                  {preMove.from} → {preMove.to}
                  {preMove.promotion ? `=${preMove.promotion.toUpperCase()}` : ''}
                </span>
              </span>
              <Button variant="ghost" size="sm" className="h-8 px-2.5" onClick={cancelArmedPreMove}>
                Cancel pre-move
              </Button>
            </div>
          ) : preMoveNotice ? (
            <div
              className="rounded-2xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3 py-2 text-xs font-semibold text-[var(--text)]"
              aria-live="polite"
              data-premove="cleared"
            >
              {preMoveNotice}
            </div>
          ) : canPreMove ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] px-3 py-2 text-[11px] leading-relaxed text-[var(--muted)]">
              <span className="font-semibold text-[var(--text)]">Pre-move:</span> select one of your pieces and its
              destination while your opponent moves.
            </div>
          ) : null}

          <PlayerBar side={bottomColor} {...bottomPlayer} untimed={untimed} />
        </section>

        <aside className="flex w-full max-w-[640px] flex-col gap-3 lg:w-[330px] lg:max-w-none lg:shrink-0">
          <section className="rounded-3xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] p-4 shadow-[0_24px_60px_-40px_rgba(0,0,0,0.9)] backdrop-blur-sm sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--muted)]">Match</span>
              <span className="rounded-full border border-[color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--accent)]">
                {isSingle ? 'Single Player' : 'Local Multiplayer'}
              </span>
            </div>

            <div
              className={cx(
                'mt-4 flex items-center gap-3 rounded-2xl border px-3.5 py-3',
                statusTone === 'danger' &&
                  'border-[color-mix(in_srgb,var(--danger)_38%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))]',
                statusTone === 'accent' &&
                  'border-[color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[var(--accent-soft)]',
                statusTone === 'neutral' && 'border-[var(--border)] bg-[var(--surface-2)]',
              )}
              role="status"
              aria-live="polite"
            >
              <span
                className={cx(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border',
                  statusTone === 'danger'
                    ? 'border-[color-mix(in_srgb,var(--danger)_35%,transparent)] text-[var(--danger)]'
                    : statusTone === 'accent'
                      ? 'border-[color-mix(in_srgb,var(--accent)_30%,transparent)] text-[var(--accent)]'
                      : 'border-[var(--border)] text-[var(--muted)]',
                )}
              >
                {engineFailed ? (
                  <AlertIcon className="h-4 w-4" />
                ) : aiThinking ? (
                  <CpuIcon className="h-4 w-4 animate-pulse" />
                ) : snapshot.status === 'over' ? (
                  <FlagIcon className="h-4 w-4" />
                ) : snapshot.inCheck ? (
                  <AlertIcon className="h-4 w-4" />
                ) : untimed ? (
                  <InfinityIcon className="h-4 w-4" />
                ) : (
                  <ClockIcon className="h-4 w-4" />
                )}
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold leading-tight text-[var(--text)]">
                  {engineFailed
                    ? 'Engine unavailable'
                    : snapshot.status === 'over' && resultCopy
                      ? `${resultCopy.kicker} — ${resultCopy.title}`
                      : engineFailed
                        ? 'Engine unavailable'
                        : pendingPromotion
                          ? 'Choose a promotion piece'
                          : snapshot.status === 'playing'
                            ? aiThinking
                              ? 'Stockfish is thinking…'
                              : isSingle
                                ? snapshot.inCheck
                                  ? 'Your king is in check'
                                  : isHumanTurn
                                    ? 'Your move'
                                    : clockStartedCaption
                                : snapshot.inCheck
                                  ? `${colorName(snapshot.turn)} is in check`
                                  : `${colorName(snapshot.turn)} to move`
                            : 'Game over'}
                </div>
                <div className="mt-0.5 truncate text-xs text-[var(--muted)]">
                  {snapshot.status === 'over'
                    ? untimed
                      ? 'This game was untimed.'
                      : 'The clocks are stopped.'
                    : isSingle
                      ? `${level?.name ?? 'Stockfish'} · ${level?.strength ?? 'Engine'}`
                      : 'Both players share this screen.'}
                </div>
              </div>
            </div>

            {engineFailed && (
              <div className="mt-3 flex items-start justify-between gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] p-3">
                <p className="text-xs leading-relaxed text-[var(--muted)]">
                  {untimed
                    ? 'Stockfish could not answer. Try loading it again.'
                    : `${engineError} Your clock is still running while it is Stockfish's turn.`}
                </p>
                <Button variant="secondary" size="sm" onClick={handleRetryEngine} className="shrink-0">
                  <RotateIcon className="h-3.5 w-3.5" />
                  Retry
                </Button>
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)]/50 px-3.5 py-3">
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--muted)]">Time</div>
                <div className="mt-1 font-mono text-lg font-semibold leading-none text-[var(--text)]">
                  {timeControlLabel(config.timeControl)}
                </div>
                <div className="mt-1.5 text-[11px] text-[var(--muted)]">
                  {untimed ? 'No clock · no flag fall' : `${timeCategory} · min + sec`}
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)]/50 px-3.5 py-3">
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--muted)]">
                  {isSingle ? 'Opponent' : 'Players'}
                </div>
                <div className="mt-1 truncate text-sm font-semibold leading-5 text-[var(--text)]">
                  {isSingle && level ? level.name : 'White vs Black'}
                </div>
                <div className="mt-1.5 text-[11px] leading-relaxed text-[var(--muted)]">
                  {isSingle
                    ? `You play ${colorName(config.humanColor)} · ${
                        config.botThinkMs
                          ? `Thinks up to ${formatThinkTime(config.botThinkMs)}`
                          : 'Default think time'
                      }`
                    : 'Pass and play'}
                </div>
              </div>
            </div>

            <Button
              variant="danger"
              size="md"
              fullWidth
              className="mt-4"
              disabled={snapshot.status !== 'playing'}
              onClick={() => setResignDialog(true)}
            >
              <FlagIcon className="h-4 w-4" />
              Resign
            </Button>
          </section>

          <section className="rounded-3xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_78%,transparent)] p-4 backdrop-blur-sm sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--muted)]">
                Move review
              </span>
              {isReviewing && (
                <Button variant="accent" size="sm" className="h-8 px-2.5" onClick={goToLive}>
                  Live
                </Button>
              )}
            </div>
            <div className="mt-3 flex items-center gap-2" role="group" aria-label="Move review">
              <Button
                variant="surface"
                size="sm"
                className="h-9 w-9 shrink-0 px-0"
                aria-label="Previous move"
                title="Previous move (Left arrow)"
                disabled={viewingPly <= 0}
                onClick={goToPrevious}
              >
                <ChevronLeftIcon className="h-4 w-4" />
              </Button>
              <span
                className="min-w-0 flex-1 text-center text-[11px] font-semibold leading-tight text-[var(--muted)]"
                aria-live="polite"
                data-review-status
              >
                {isReviewing
                  ? viewingPly === 0
                    ? `Reviewing start position · ${snapshot.ply} ${snapshot.ply === 1 ? 'move' : 'moves'} played`
                    : `Reviewing move ${viewingPly} of ${snapshot.ply}`
                  : snapshot.ply === 0
                    ? 'Start position'
                    : `Live · move ${snapshot.ply}`}
              </span>
              <Button
                variant="surface"
                size="sm"
                className="h-9 w-9 shrink-0 px-0"
                aria-label="Next move"
                title="Next move (Right arrow)"
                disabled={!isReviewing || viewingPly >= snapshot.ply}
                onClick={goToNext}
              >
                <ChevronRightIcon className="h-4 w-4" />
              </Button>
            </div>
          </section>

          <section className="flex min-h-0 flex-col rounded-3xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_78%,transparent)] p-4 backdrop-blur-sm sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--muted)]">Moves</span>
              <span className="font-mono text-[11px] text-[var(--muted)]">
                {viewSnapshot.ply === 0
                  ? 'Start position'
                  : `${movePairs.length} ${movePairs.length === 1 ? 'move' : 'moves'}${
                      isReviewing ? ` of ${Math.ceil(snapshot.ply / 2)}` : ''
                    }`}
              </span>
            </div>

            <div
              ref={movesListRef}
              className="chess-scroll mt-3 max-h-40 overflow-y-auto pr-1 lg:max-h-[30vh]"
              aria-label="Move history"
            >
              {movePairs.length === 0 ? (
                <div className="flex min-h-20 flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] px-4 text-center">
                  <p className="text-sm text-[var(--muted)]">The board is set.</p>
                  <p className="mt-0.5 text-xs text-[var(--muted)]/70">
                    {isSingle ? 'White opens the game.' : 'White moves first.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-0.5 font-mono text-[13px]">
                  {movePairs.map((pair, index) => {
                    const isLastPair = index === movePairs.length - 1
                    return (
                      <div
                        key={pair.number}
                        className={cx(
                          'grid grid-cols-[2.1rem_1fr_1fr] items-center gap-1 rounded-lg px-2 py-1.5',
                          isLastPair ? 'bg-[var(--surface-2)] text-[var(--text)]' : 'text-[var(--muted)]',
                        )}
                      >
                        <span className="text-[var(--muted)]">{pair.number}.</span>
                        <span className={cx('font-semibold', !pair.black && isLastPair && 'text-[var(--accent)]')}>
                          {pair.white ?? '…'}
                        </span>
                        <span className={cx('font-semibold', pair.black && isLastPair && 'text-[var(--accent)]')}>
                          {pair.black ?? ''}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </section>
        </aside>
      </main>

      <Dialog
        open={pendingPromotion !== null}
        onClose={() => {
          setPendingPromotion(null)
          clearSelection()
        }}
        labelledBy="promotion-title"
        widthClass="max-w-sm"
      >
        <div className="text-center">
          <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[var(--accent)]">Promotion</span>
          <h2 id="promotion-title" className="mt-2 font-display text-2xl font-semibold text-[var(--text)]">
            Choose your piece
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
            {pendingPromotion?.mode === 'premove'
              ? 'Choose the piece your pawn will become when the pre-move is played.'
              : untimed
                ? 'Your pawn reached the final rank. Choose its new piece.'
                : 'Your pawn reached the final rank. Your clock is still running.'}
          </p>
        </div>
        <div className="mt-5 grid grid-cols-4 gap-2">
          {PROMOTION_OPTIONS.map(({ piece, label }, index) => (
            <button
              key={piece}
              type="button"
              data-autofocus={index === 0 ? 'true' : undefined}
              onClick={() => {
                clickSound()
                handlePromotion(piece)
              }}
              className="group flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] px-2 pb-3 pt-2 text-center transition-colors hover:border-[var(--accent)] hover:bg-[var(--surface-3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <PieceIcon
                color={pendingPromotion?.color ?? snapshot.turn}
                type={piece}
                className="h-14 w-14 transition-transform duration-150 group-hover:scale-105"
              />
              <span className="text-[11px] font-semibold text-[var(--text)]">{label}</span>
            </button>
          ))}
        </div>
        <Button
          variant="ghost"
          size="md"
          fullWidth
          className="mt-3"
          onClick={() => {
            setPendingPromotion(null)
            clearSelection()
          }}
        >
          Cancel move
        </Button>
      </Dialog>

      <Dialog
        open={resignDialog}
        onClose={() => setResignDialog(false)}
        labelledBy="resign-title"
        widthClass="max-w-sm"
      >
        <div className="text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]">
            <FlagIcon className="h-5 w-5" />
          </span>
          <h2 id="resign-title" className="mt-4 font-display text-2xl font-semibold text-[var(--text)]">
            {isSingle ? 'Resign this game?' : 'Who resigns?'}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
            {isSingle
              ? 'Stockfish will be awarded the win. This cannot be undone.'
              : 'Choose the player who is conceding the game.'}
          </p>
        </div>

        {isSingle ? (
          <div className="mt-6 space-y-2">
            <Button
              variant="danger"
              size="lg"
              fullWidth
              data-autofocus="true"
              onClick={() => handleResign(config.humanColor)}
            >
              Resign game
            </Button>
            <Button variant="secondary" size="lg" fullWidth onClick={() => setResignDialog(false)}>
              Keep playing
            </Button>
          </div>
        ) : (
          <div className="mt-6 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <Button variant="danger" size="lg" data-autofocus="true" onClick={() => handleResign('w')}>
                White
              </Button>
              <Button variant="danger" size="lg" onClick={() => handleResign('b')}>
                Black
              </Button>
            </div>
            <Button variant="secondary" size="lg" fullWidth onClick={() => setResignDialog(false)}>
              Keep playing
            </Button>
          </div>
        )}
      </Dialog>

      <Dialog
        open={leaveDialog}
        onClose={() => setLeaveDialog(false)}
        labelledBy="leave-title"
        widthClass="max-w-sm"
      >
        <div className="text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]">
            <ArrowLeftIcon className="h-5 w-5" />
          </span>
          <h2 id="leave-title" className="mt-4 font-display text-2xl font-semibold text-[var(--text)]">
            Leave this game?
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
            {untimed
              ? 'The current game will be abandoned. This cannot be undone.'
              : 'The current game will be abandoned. The clocks keep running until you choose.'}
          </p>
        </div>
        <div className="mt-6 space-y-2">
          <Button variant="secondary" size="lg" fullWidth data-autofocus="true" onClick={() => setLeaveDialog(false)}>
            Keep playing
          </Button>
          <Button
            variant="danger"
            size="lg"
            fullWidth
            onClick={() => {
              setLeaveDialog(false)
              onExitToMenu()
            }}
          >
            Leave game
          </Button>
        </div>
      </Dialog>

      <Dialog open={resultVisible && result !== null && !analysisOpen} locked labelledBy="result-title">
        {result && resultCopy && (
          <div className="text-center">
            <div className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-[28px] border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--accent-soft)]">
              {result.winner ? (
                <PieceIcon color={result.winner} type="k" className="h-16 w-16 drop-shadow-[0_6px_10px_rgba(0,0,0,0.35)]" />
              ) : (
                <div className="flex items-center">
                  <PieceIcon color="w" type="k" className="h-13 w-13 -rotate-6 drop-shadow-[0_6px_10px_rgba(0,0,0,0.35)]" />
                  <PieceIcon color="b" type="k" className="-ml-2 h-13 w-13 rotate-6 drop-shadow-[0_6px_10px_rgba(0,0,0,0.35)]" />
                </div>
              )}
              {result.winner && (
                <span className="absolute -right-2 -top-2 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--accent)] shadow-lg">
                  <CrownIcon className="h-4 w-4" />
                </span>
              )}
            </div>

            <div className="mt-5 text-[10px] font-bold uppercase tracking-[0.26em] text-[var(--accent)]">
              {resultCopy.kicker}
            </div>
            <h2 id="result-title" className="mt-2 font-display text-4xl font-semibold tracking-tight text-[var(--text)]">
              {resultCopy.title}
            </h2>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-[var(--muted)]">{resultCopy.detail}</p>

            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs text-[var(--muted)]">
              {untimed ? <InfinityIcon className="h-3.5 w-3.5" /> : <ClockIcon className="h-3.5 w-3.5" />}
              {timeControlLabel(config.timeControl)}
              <span className="text-[var(--border-strong)]">•</span>
              {isSingle && level ? level.name : 'Local Multiplayer'}
            </div>

            <div className="mt-6 space-y-2">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                data-autofocus="true"
                onClick={() => setAnalysisOpen(true)}
              >
                <AnalysisIcon className="h-4.5 w-4.5" />
                Analyze game
              </Button>
              <Button variant="secondary" size="lg" fullWidth onClick={onRematch}>
                <RotateIcon className="h-4.5 w-4.5" />
                Rematch
              </Button>
              <Button variant="secondary" size="lg" fullWidth onClick={onChangeSetup}>
                Change setup
              </Button>
              <Button variant="ghost" size="md" fullWidth onClick={onExitToMenu}>
                Main menu
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {analysisOpen && (
        <AnalysisDialog
          config={config}
          history={snapshot.history}
          result={result}
          onClose={() => setAnalysisOpen(false)}
        />
      )}
    </div>
  )
}
