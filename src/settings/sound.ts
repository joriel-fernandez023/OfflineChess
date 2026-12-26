export type SoundCue = 'click' | 'move' | 'capture' | 'check' | 'castle' | 'checkmate'

export interface SoundConfig {
  enabled: boolean
  /** Master volume from 0 to 1. */
  volume: number
}

type AudioContextConstructor = typeof AudioContext

class SoundEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private config: SoundConfig = { enabled: true, volume: 0.7 }
  private unlockPromise: Promise<void> | null = null

  configure(config: SoundConfig): void {
    this.config = { ...config }
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.masterLevel(), this.ctx.currentTime, 0.015)
    }
  }

  private masterLevel(): number {
    if (!this.config.enabled) return 0
    return Math.pow(this.config.volume, 1.35) * 0.78
  }

  /** Must be called from a user gesture at least once (browser autoplay policy). */
  unlock(): Promise<void> {
    if (this.unlockPromise) return this.unlockPromise

    this.unlockPromise = new Promise<void>((resolve) => {
      try {
        if (typeof window === 'undefined') {
          resolve()
          return
        }
        const Ctor: AudioContextConstructor | undefined =
          window.AudioContext ??
          (window as typeof window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext
        if (!Ctor) {
          resolve()
          return
        }
        const ctx = new Ctor({ latencyHint: 'interactive' })
        this.ctx = ctx
        const master = ctx.createGain()
        master.gain.value = this.masterLevel()
        master.connect(ctx.destination)
        this.master = master
        this.noiseBuffer = this.createNoiseBuffer(ctx)

        if (ctx.state === 'suspended') {
          void ctx.resume().then(resolve).catch(() => resolve())
        } else {
          resolve()
        }
      } catch {
        this.unlockPromise = null
        resolve()
      }
    })

    return this.unlockPromise
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 1.2)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 0x2f6e2b1
    for (let i = 0; i < length; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0
      data[i] = (seed / 0xffffffff) * 2 - 1
    }
    return buffer
  }

  private tone(
    ctx: AudioContext,
    start: number,
    opts: {
      freq: number
      endFreq?: number
      duration: number
      gain: number
      type?: OscillatorType
      attack?: number
    },
  ): void {
    if (!this.master) return
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    const attack = opts.attack ?? 0.004
    osc.type = opts.type ?? 'sine'
    osc.frequency.setValueAtTime(Math.max(1, opts.freq), start)
    if (opts.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.endFreq), start + opts.duration)
    }
    env.gain.setValueAtTime(0.0001, start)
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), start + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, start + opts.duration)
    osc.connect(env)
    env.connect(this.master)
    osc.start(start)
    osc.stop(start + opts.duration + 0.03)
  }

  private noise(
    ctx: AudioContext,
    start: number,
    opts: {
      duration: number
      gain: number
      filter: BiquadFilterType
      freq: number
      q?: number
      endFreq?: number
      attack?: number
    },
  ): void {
    if (!this.master || !this.noiseBuffer) return
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const filter = ctx.createBiquadFilter()
    filter.type = opts.filter
    filter.frequency.setValueAtTime(opts.freq, start)
    if (opts.endFreq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), start + opts.duration)
    }
    filter.Q.value = opts.q ?? 0.8
    const env = ctx.createGain()
    const attack = opts.attack ?? 0.003
    env.gain.setValueAtTime(0.0001, start)
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), start + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, start + opts.duration)

    src.connect(filter)
    filter.connect(env)
    env.connect(this.master)
    src.start(start)
    src.stop(start + opts.duration + 0.03)
  }

  private playClick(ctx: AudioContext, t: number): void {
    this.noise(ctx, t, { duration: 0.025, gain: 0.06, filter: 'highpass', freq: 2200 })
    this.tone(ctx, t, { freq: 760, endFreq: 520, duration: 0.055, gain: 0.14, type: 'triangle' })
  }

  private playWoodKnock(ctx: AudioContext, t: number, pitch = 1, strength = 1): void {
    this.tone(ctx, t, {
      freq: 250 * pitch,
      endFreq: 138 * pitch,
      duration: 0.085,
      gain: 0.34 * strength,
      type: 'sine',
    })
    this.tone(ctx, t, {
      freq: 510 * pitch,
      endFreq: 250 * pitch,
      duration: 0.038,
      gain: 0.09 * strength,
      type: 'triangle',
    })
    this.noise(ctx, t, {
      duration: 0.04,
      gain: 0.13 * strength,
      filter: 'lowpass',
      freq: 1100 * pitch,
      endFreq: 380,
    })
  }

  private playMove(ctx: AudioContext, t: number): void {
    this.playWoodKnock(ctx, t)
  }

  private playCapture(ctx: AudioContext, t: number): void {
    this.tone(ctx, t, { freq: 160, endFreq: 54, duration: 0.15, gain: 0.5, type: 'sine' })
    this.tone(ctx, t, { freq: 340, endFreq: 110, duration: 0.065, gain: 0.16, type: 'triangle' })
    this.noise(ctx, t, {
      duration: 0.075,
      gain: 0.28,
      filter: 'bandpass',
      freq: 1500,
      endFreq: 500,
      q: 0.7,
    })
    this.playWoodKnock(ctx, t + 0.018, 0.8, 0.45)
  }

  private playCastle(ctx: AudioContext, t: number): void {
    // Two quick wooden knocks: king first, rook settling a beat later.
    this.playWoodKnock(ctx, t, 0.94, 0.88)
    this.playWoodKnock(ctx, t + 0.1, 1.1, 0.96)
  }

  private playCheck(ctx: AudioContext, t: number): void {
    this.tone(ctx, t, { freq: 880, duration: 0.17, gain: 0.17, type: 'sine', attack: 0.006 })
    this.tone(ctx, t, { freq: 1760, duration: 0.11, gain: 0.055, type: 'sine' })
    this.tone(ctx, t + 0.13, { freq: 1174.66, duration: 0.28, gain: 0.19, type: 'sine', attack: 0.006 })
    this.tone(ctx, t + 0.13, { freq: 2349.32, duration: 0.14, gain: 0.045, type: 'sine' })
  }

  private playCheckmate(ctx: AudioContext, t: number): void {
    // A deep closing chord with a bright bell on top.
    this.tone(ctx, t, { freq: 92, endFreq: 46, duration: 0.7, gain: 0.5, type: 'sine', attack: 0.008 })
    this.noise(ctx, t, { duration: 0.22, gain: 0.1, filter: 'lowpass', freq: 520, endFreq: 120, attack: 0.01 })

    const chord = [130.81, 261.63, 329.63, 392.0]
    chord.forEach((freq, index) => {
      this.tone(ctx, t + index * 0.035, {
        freq,
        duration: 1.05,
        gain: 0.15 - index * 0.018,
        type: 'triangle',
        attack: 0.018,
      })
    })

    const bells = [784.0, 1046.5, 1318.51]
    bells.forEach((freq, index) => {
      this.tone(ctx, t + 0.08 + index * 0.105, {
        freq,
        duration: 0.5,
        gain: 0.13 - index * 0.02,
        type: 'sine',
        attack: 0.006,
      })
    })
  }

  play(cue: SoundCue, delayMs = 0): void {
    if (!this.config.enabled || this.config.volume <= 0) return
    const ctx = this.ctx
    if (!ctx || ctx.state !== 'running') return

    const t = ctx.currentTime + Math.max(0, delayMs) / 1000 + 0.006
    try {
      switch (cue) {
        case 'click':
          this.playClick(ctx, t)
          break
        case 'move':
          this.playMove(ctx, t)
          break
        case 'capture':
          this.playCapture(ctx, t)
          break
        case 'castle':
          this.playCastle(ctx, t)
          break
        case 'check':
          this.playCheck(ctx, t)
          break
        case 'checkmate':
          this.playCheckmate(ctx, t)
          break
      }
    } catch {
      // Never let a failed audio node interrupt a game.
    }
  }
}

export const sound = new SoundEngine()

export function clickSound(): void {
  sound.play('click')
}

/** Unlocks audio on the first pointer or keyboard interaction. */
export function installAudioUnlock(): () => void {
  const unlock = () => {
    void sound.unlock()
  }
  window.addEventListener('pointerdown', unlock, { capture: true, passive: true })
  window.addEventListener('keydown', unlock, { capture: true })
  return () => {
    window.removeEventListener('pointerdown', unlock, { capture: true } as EventListenerOptions)
    window.removeEventListener('keydown', unlock, { capture: true } as EventListenerOptions)
  }
}
