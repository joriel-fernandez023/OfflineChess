import type { EngineProfile } from './levels'
import type { Color } from './types'

export type PromotionPiece = 'q' | 'r' | 'b' | 'n'

export interface EngineMove {
  from: string
  to: string
  promotion?: PromotionPiece
}

export interface EngineSearchRequest {
  fen: string
  profile: EngineProfile
  /** Time the engine is allowed to think, already bounded by its remaining clock. */
  budgetMs: number
  /**
   * When true (the default), a level's depth cap may end the search before the
   * budget is spent. A chosen thinking time turns this off so every level
   * searches for the full movetime budget.
   */
  useDepthCap?: boolean
}

/**
 * Builds the UCI search command. A time-only search lets every level use the
 * full chosen thinking time; only the default level pacing applies a depth cap.
 */
export function moveSearchCommand(profile: EngineProfile, budgetMs: number, useDepthCap = true): string {
  const movetime = Math.max(1, Math.round(budgetMs))
  return useDepthCap && profile.depth !== null
    ? `go movetime ${movetime} depth ${profile.depth}`
    : `go movetime ${movetime}`
}

export interface EngineAnalysisRequest {
  fen: string
  /** Time the engine is allowed to search this position. */
  movetimeMs: number
}

export interface EngineScore {
  /** Centipawns from the side to move's perspective. */
  cp: number | null
  /** Moves to mate from the side to move's perspective; negative means being mated. */
  mate: number | null
}

export interface EngineEvaluation extends EngineScore {
  bestMove: EngineMove | null
  depth: number
}

export interface EngineInfo {
  score: EngineScore | null
  depth: number | null
  /** First move of the reported principal variation, in UCI coordinates. */
  pv: string | null
  /** True when the score is a lower/upper bound rather than an exact value. */
  bound: boolean
}

type EngineState = 'idle' | 'loading' | 'ready' | 'error'

interface SearchCommon {
  cancelled: boolean
  guardTimer: number | null
  stopTimer: number | null
  depth: number
  score: EngineScore | null
  fallbackScore: EngineScore | null
  bestMoveRaw: string | null
}

interface MoveSearch extends SearchCommon {
  kind: 'move'
  request: EngineSearchRequest
  resolve: (move: EngineMove | null) => void
  candidates: Map<number, string>
}

interface EvalSearch extends SearchCommon {
  kind: 'evaluate'
  request: EngineAnalysisRequest
  resolve: (evaluation: EngineEvaluation | null) => void
}

type ActiveSearch = MoveSearch | EvalSearch

type QueuedJob =
  | { kind: 'move'; request: EngineSearchRequest; resolve: (move: EngineMove | null) => void }
  | { kind: 'evaluate'; request: EngineAnalysisRequest; resolve: (evaluation: EngineEvaluation | null) => void }

const PROMOTIONS = new Set(['q', 'r', 'b', 'n'])

export function parseUciMove(raw: string): EngineMove | null {
  const match = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(raw.trim())
  if (!match) return null
  const [, from, to, promotion] = match
  if (!promotion) return { from, to }
  const piece = promotion.toLowerCase()
  if (!PROMOTIONS.has(piece)) return null
  return { from, to, promotion: piece as PromotionPiece }
}

/** Extracts the score, depth and first principal-variation move from a UCI "info" line. */
export function parseEngineInfo(line: string): EngineInfo | null {
  if (!line.startsWith('info ')) return null
  const depthMatch = /\bdepth (\d+)\b/.exec(line)
  const scoreMatch = /\bscore (cp|mate) (-?\d+)\b/.exec(line)
  const pvMatch = /\bpv ([a-h][1-8][a-h][1-8][qrbn]?)(?:\s|$)/.exec(line)
  if (!depthMatch && !scoreMatch && !pvMatch) return null

  let score: EngineScore | null = null
  if (scoreMatch) {
    const value = Number(scoreMatch[2])
    score = scoreMatch[1] === 'cp' ? { cp: value, mate: null } : { cp: null, mate: value }
  }

  return {
    score,
    depth: depthMatch ? Number(depthMatch[1]) : null,
    pv: pvMatch ? pvMatch[1] : null,
    bound: /\b(lowerbound|upperbound)\b/.test(line),
  }
}

/** Converts a UCI engine move into the short algebraic coordinates accepted by chess.js. */
export function engineMoveToCoordinates(move: EngineMove): { from: string; to: string; promotion?: PromotionPiece } {
  return move.promotion ? { from: move.from, to: move.to, promotion: move.promotion } : { from: move.from, to: move.to }
}

export class StockfishClient {
  private worker: Worker | null = null
  private state: EngineState = 'idle'
  private loadPromise: Promise<void> | null = null
  private resolveBoot: (() => void) | null = null
  private rejectBoot: ((error: Error) => void) | null = null
  private bootTimer: number | null = null
  private bootStage: 'idle' | 'uci' | 'isready' | 'done' = 'idle'

  private active: ActiveSearch | null = null
  private queued: QueuedJob | null = null

  get status(): EngineState {
    return this.state
  }

  get isReady(): boolean {
    return this.state === 'ready' && this.worker !== null
  }

  /** Loads the worker and completes the UCI handshake. Safe to call repeatedly. */
  preload(): Promise<void> {
    if (this.isReady) return Promise.resolve()
    if (this.loadPromise) return this.loadPromise

    this.state = 'loading'
    this.loadPromise = this.boot().catch((error: unknown) => {
      this.teardown()
      const message = error instanceof Error ? error.message : 'The chess engine could not be loaded.'
      const wrapped = new Error(message)
      this.state = 'error'
      this.loadPromise = null
      throw wrapped
    })
    return this.loadPromise
  }

  private boot(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      try {
        if (typeof Worker === 'undefined') {
          reject(new Error('Web Workers are not supported in this browser.'))
          return
        }
        const base = import.meta.env.BASE_URL || '/'
        const workerUrl = new URL(`${base}engine/stockfish-19-lite-single.js`, window.location.href).href
        const worker = new Worker(workerUrl)
        this.worker = worker
        this.resolveBoot = resolve
        this.rejectBoot = reject
        this.bootStage = 'uci'

        worker.onmessage = (event: MessageEvent<unknown>) => {
          this.handleRawMessage(event.data)
        }
        worker.onerror = () => {
          this.handleWorkerFailure(new Error('The chess engine stopped unexpectedly.'))
        }
        worker.onmessageerror = () => {
          this.handleWorkerFailure(new Error('The chess engine sent an unreadable response.'))
        }

        this.bootTimer = window.setTimeout(() => {
          if (this.bootStage !== 'done') {
            this.handleWorkerFailure(new Error('The chess engine took too long to start.'))
          }
        }, 15000)

        this.post('uci')
      } catch (error) {
        reject(error instanceof Error ? error : new Error('The chess engine could not be started.'))
      }
    })
  }

  private handleRawMessage(data: unknown): void {
    const text = typeof data === 'string' ? data : String(data ?? '')
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim()
      if (line) this.handleLine(line)
    }
  }

  private handleLine(line: string): void {
    if (this.bootStage === 'uci') {
      if (line === 'uciok') {
        this.bootStage = 'isready'
        this.post('setoption name Hash value 16')
        this.post('isready')
      }
      return
    }

    if (this.bootStage === 'isready') {
      if (line === 'readyok') {
        this.bootStage = 'done'
        this.state = 'ready'
        this.clearBootTimer()
        const resolve = this.resolveBoot
        this.resolveBoot = null
        this.rejectBoot = null
        resolve?.()
      }
      return
    }

    if (line.startsWith('info ')) {
      this.collectInfo(line)
      return
    }

    if (line.startsWith('bestmove')) {
      const active = this.active
      if (!active) return
      const bestMove = line.split(/\s+/)[1] ?? ''
      if (bestMove && bestMove !== '(none)') active.bestMoveRaw = bestMove
      this.finishSearch(active, active.bestMoveRaw)
    }
  }

  private collectInfo(line: string): void {
    const active = this.active
    if (!active) return
    const info = parseEngineInfo(line)
    if (!info) return

    if (info.depth !== null) active.depth = info.depth
    if (info.score) {
      if (info.bound) active.fallbackScore = info.score
      else active.score = info.score
    }

    if (active.kind === 'evaluate') {
      // If "bestmove" never arrives, the last principal variation is still a usable move.
      if (info.pv) active.bestMoveRaw = info.pv
      return
    }

    if (active.request.profile.multiPv <= 1 || !info.pv) return
    const multiPvMatch = /\bmultipv (\d+)\b/.exec(line)
    const index = multiPvMatch ? Number(multiPvMatch[1]) : 1
    if (index < 1 || index > active.request.profile.multiPv) return
    active.candidates.set(index, info.pv)
  }

  private pickMove(active: MoveSearch, bestMoveRaw: string): EngineMove | null {
    const direct = parseUciMove(bestMoveRaw)
    const { profile } = active.request

    if (profile.multiPv <= 1) return direct

    const entries = [...active.candidates.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, raw]) => parseUciMove(raw))
      .filter((move): move is EngineMove => move !== null)

    if (entries.length === 0) return direct

    const weights: number[] = []
    for (let index = 0; index < entries.length; index += 1) {
      weights.push(profile.weights[index] ?? 1 / entries.length)
    }
    const total = weights.reduce((sum, weight) => sum + weight, 0)
    let roll = Math.random() * total
    let picked = entries[0]
    for (let index = 0; index < entries.length; index += 1) {
      roll -= weights[index]
      if (roll <= 0) {
        picked = entries[index]
        break
      }
    }
    return picked
  }

  /** Finishes the active search, resolves its promise and starts the next queued job. */
  private finishSearch(search: ActiveSearch, fallbackBestRaw: string | null = null): void {
    if (this.active !== search) return
    this.clearSearchTimers(search)
    this.active = null

    if (search.kind === 'move') {
      if (search.cancelled) {
        search.resolve(null)
      } else {
        const raw = search.bestMoveRaw ?? fallbackBestRaw ?? ''
        const move = raw ? this.pickMove(search, raw) : null
        search.resolve(move)
      }
    } else if (search.cancelled) {
      search.resolve(null)
    } else {
      const raw = search.bestMoveRaw ?? fallbackBestRaw
      const bestMove = raw ? parseUciMove(raw) : null
      const score = search.score ?? search.fallbackScore
      if (!bestMove && !score) {
        search.resolve(null)
      } else {
        search.resolve({
          cp: score?.cp ?? null,
          mate: score?.mate ?? null,
          bestMove,
          depth: search.depth,
        })
      }
    }

    this.startQueued()
  }

  private startQueued(): void {
    if (this.active || !this.queued || !this.isReady) return
    const next = this.queued
    this.queued = null
    this.startSearch(next)
  }

  private startSearch(job: QueuedJob): void {
    if (!this.isReady || !this.worker) {
      job.resolve(null)
      return
    }

    const common: SearchCommon = {
      cancelled: false,
      guardTimer: null,
      stopTimer: null,
      depth: 0,
      score: null,
      fallbackScore: null,
      bestMoveRaw: null,
    }

    let search: ActiveSearch
    let guardMs: number

    if (job.kind === 'move') {
      const { profile, budgetMs } = job.request
      search = { ...common, kind: 'move', request: job.request, resolve: job.resolve, candidates: new Map() }
      this.active = search

      this.post(`setoption name UCI_LimitStrength value ${profile.elo !== null ? 'true' : 'false'}`)
      if (profile.elo !== null) {
        this.post(`setoption name UCI_Elo value ${profile.elo}`)
      }
      this.post(`setoption name Skill Level value ${profile.skill}`)
      this.post(`setoption name MultiPV value ${profile.multiPv}`)
      this.post(`position fen ${job.request.fen}`)

      this.post(moveSearchCommand(profile, budgetMs, job.request.useDepthCap ?? true))

      guardMs = Math.max(1800, Math.round(budgetMs) + 1800)
    } else {
      const movetimeMs = Math.max(1, Math.round(job.request.movetimeMs))
      search = { ...common, kind: 'evaluate', request: job.request, resolve: job.resolve }
      this.active = search

      // Post-game review always uses full-strength Stockfish with a single line.
      this.post('setoption name UCI_LimitStrength value false')
      this.post('setoption name Skill Level value 20')
      this.post('setoption name MultiPV value 1')
      this.post(`position fen ${job.request.fen}`)
      this.post(`go movetime ${movetimeMs}`)

      guardMs = Math.max(1800, movetimeMs + 1800)
    }

    if (typeof window !== 'undefined') {
      search.guardTimer = window.setTimeout(() => {
        if (this.active !== search) return
        this.post('stop')
        search.stopTimer = window.setTimeout(() => {
          if (this.active !== search) return
          // The engine ignored "stop". Resolve with the best information seen so far.
          const fallback = search.kind === 'move' ? (search.candidates.get(1) ?? null) : search.bestMoveRaw
          this.finishSearch(search, fallback)
        }, 1500)
      }, guardMs)
    }
  }

  /**
   * Cancels any queued job, stops the active one and runs the new job as soon as
   * the engine is idle again. Interactive move requests and analysis share the
   * one worker so they never interleave UCI commands.
   */
  private enqueue(job: QueuedJob): void {
    if (this.queued) {
      const queued = this.queued
      this.queued = null
      queued.resolve(null)
    }

    if (this.active) {
      if (!this.active.cancelled) {
        this.active.cancelled = true
        this.post('stop')
      }
      this.queued = job
    } else {
      this.startSearch(job)
    }
  }

  /** Requests a move. Any previous unfinished search is cancelled. */
  chooseMove(request: EngineSearchRequest): Promise<EngineMove | null> {
    if (!this.isReady || !this.worker) {
      return Promise.reject(new Error('The chess engine is not ready yet.'))
    }
    return new Promise<EngineMove | null>((resolve) => {
      this.enqueue({ kind: 'move', request, resolve })
    })
  }

  /**
   * Evaluates a position at full strength. The score is from the side to move's
   * perspective. Any previous unfinished search is cancelled.
   */
  evaluatePosition(request: EngineAnalysisRequest): Promise<EngineEvaluation | null> {
    if (!this.isReady || !this.worker) {
      return Promise.reject(new Error('The chess engine is not ready yet.'))
    }
    return new Promise<EngineEvaluation | null>((resolve) => {
      this.enqueue({ kind: 'evaluate', request, resolve })
    })
  }

  /** Stops any running or queued search. Does not terminate the worker. */
  cancel(): void {
    if (this.queued) {
      const queued = this.queued
      this.queued = null
      queued.resolve(null)
    }
    const active = this.active
    if (active && !active.cancelled) {
      active.cancelled = true
      this.post('stop')
    }
  }

  private post(command: string): void {
    this.worker?.postMessage(command)
  }

  private clearBootTimer(): void {
    if (this.bootTimer !== null) {
      window.clearTimeout(this.bootTimer)
      this.bootTimer = null
    }
  }

  private clearSearchTimers(search: ActiveSearch): void {
    if (search.guardTimer !== null) window.clearTimeout(search.guardTimer)
    if (search.stopTimer !== null) window.clearTimeout(search.stopTimer)
    search.guardTimer = null
    search.stopTimer = null
  }

  private handleWorkerFailure(error: Error): void {
    const active = this.active
    const queued = this.queued
    this.active = null
    this.queued = null

    if (active) {
      this.clearSearchTimers(active)
      active.cancelled = true
      if (active.kind === 'move') active.resolve(null)
      else active.resolve(null)
    }
    if (queued) {
      if (queued.kind === 'move') queued.resolve(null)
      else queued.resolve(null)
    }

    this.teardown()
    this.state = 'error'
    this.loadPromise = null
    this.rejectBoot?.(error)
    this.resolveBoot = null
    this.rejectBoot = null
  }

  private teardown(): void {
    this.clearBootTimer()
    this.active = null
    this.queued = null
    this.bootStage = 'idle'
    if (this.worker) {
      this.worker.onmessage = null
      this.worker.onerror = null
      this.worker.onmessageerror = null
      this.worker.terminate()
      this.worker = null
    }
  }
}

let sharedClient: StockfishClient | null = null

export function getStockfish(): StockfishClient {
  if (!sharedClient) sharedClient = new StockfishClient()
  return sharedClient
}

export function boardOrientationFor(color: Color): 'white' | 'black' {
  return color === 'w' ? 'white' : 'black'
}
