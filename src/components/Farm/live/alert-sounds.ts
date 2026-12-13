import { reactive, ref, watch } from 'vue'
import type { LiveAlert } from './live-model'

/**
 * Sounds for the Live page's alerts. The tones are synthesised (Web Audio), so there are no audio files to ship.
 * Which alerts sound, and when, is decided here; LiveView only hands over the current alerts after each poll.
 */

export type SoundCategory = 'failed' | 'paused' | 'offline' | 'lowUse' | 'warning' | 'finished'

/** Most urgent first: several new alerts in one poll play in this order */
export const SOUND_CATEGORIES: { key: SoundCategory; label: string }[] = [
  { key: 'failed', label: 'Failed print or printer error' },
  { key: 'paused', label: 'Paused print' },
  { key: 'offline', label: 'Printer or server offline' },
  { key: 'lowUse', label: 'Low utilisation' },
  { key: 'warning', label: 'Order warnings' },
  { key: 'finished', label: 'Print finished' }
]

export function soundCategory(a: LiveAlert): SoundCategory | null {
  if (a.id === 'server') return 'offline'
  if (a.id === LOW_USE_ID) return 'lowUse'
  if (a.kind === 'hardware') return 'failed'
  if (a.kind === 'workflow') return 'warning'
  if (a.id.endsWith(':offline') || a.id.endsWith(':unknown')) return 'offline'
  if (a.id.endsWith(':paused') || a.id.includes(':pause-printer:')) return 'paused'
  if (a.id.includes(':complete:')) return 'finished'
  return null
}

// ---------------------------------------------------------------------------------------------------------------
// Low utilisation
// ---------------------------------------------------------------------------------------------------------------

export const LOW_USE_ID = 'farm:low-utilisation'

export function lowUseAlert(utilisation: number, threshold: number): LiveAlert {
  return {
    id: LOW_USE_ID,
    severity: 'warning',
    kind: 'operational',
    printerId: null,
    printerName: 'Farm',
    orderNumber: null,
    unit: null,
    title: 'Low utilisation',
    detail: `${utilisation}% printing, below ${threshold}%, with work waiting`,
    action: 'Start the next jobs on the free printers',
    url: null
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Preferences
// ---------------------------------------------------------------------------------------------------------------

export interface SoundPrefs {
  enabled: boolean
  /** 0 to 100 */
  volume: number
  categories: Record<SoundCategory, boolean>
  /** Low utilisation alert: below this percentage of enabled printers printing (0 = no alert) */
  lowUseBelow: number
  /** ...for this many minutes in a row, so the gap between two jobs does not count */
  lowUseMinutes: number
}

const KEY = 'live.sounds.v1'

export function useSoundPrefs() {
  const defaults: SoundPrefs = {
    enabled: true,
    volume: 70,
    categories: { failed: true, paused: true, offline: true, lowUse: true, warning: true, finished: true },
    lowUseBelow: 50,
    lowUseMinutes: 10
  }
  let stored: Partial<SoundPrefs> = {}
  try {
    stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
  } catch {
    // unreadable storage: defaults
  }
  const prefs = reactive<SoundPrefs>({
    ...defaults,
    ...stored,
    categories: { ...defaults.categories, ...stored.categories }
  })
  watch(
    prefs,
    (v) => {
      try {
        localStorage.setItem(KEY, JSON.stringify(v))
      } catch {
        // private mode or storage full: preferences just don't stick
      }
    },
    { deep: true }
  )
  return prefs
}

// ---------------------------------------------------------------------------------------------------------------
// When to sound
// ---------------------------------------------------------------------------------------------------------------

/** A printer that drops off Wi-Fi for a moment is not worth a sound */
const OFFLINE_HOLD_MS = 20_000
/** Time on top of the auto-resume wait for the server to notice the pause and the printer to resume */
const AUTO_RESUME_MARGIN_MS = 25_000
/** How long a pause stays quiet when auto-resume will clear it after `delaySeconds` */
export const autoResumeHoldMs = (delaySeconds: number) => delaySeconds * 1000 + AUTO_RESUME_MARGIN_MS
/** An alert that flickers away and back within this is the same alert */
const FORGET_MS = 60_000

/**
 * Picks the alerts that are new enough to sound. An alert sounds once, when it first appears (or once it has lasted
 * its hold time). Whatever is already there when the page opens stays quiet.
 */
export function createAlertWatcher() {
  const seen = new Map<string, { since: number; last: number; sounded: boolean }>()
  let primed = false

  return function update(
    alerts: LiveAlert[],
    acks: Record<string, number>,
    now: number,
    /** Seconds until auto-resume acts on this printer's pauses; null when it won't */
    autoResumeDelay: (printerId: number) => number | null = () => null
  ): SoundCategory[] {
    const due = new Set<SoundCategory>()
    const present = new Set<string>()
    for (const a of alerts) {
      const category = soundCategory(a)
      if (!category) continue
      present.add(a.id)
      let entry = seen.get(a.id)
      if (!entry) {
        entry = { since: now, last: now, sounded: !primed }
        seen.set(a.id, entry)
      }
      entry.last = now
      if (entry.sounded || acks[a.id]) continue
      let hold = category === 'offline' && a.id !== 'server' ? OFFLINE_HOLD_MS : 0
      const pause = category === 'paused' || a.id.includes(':pause-error:')
      const delay = pause && a.printerId !== null ? autoResumeDelay(a.printerId) : null
      if (delay !== null) hold = autoResumeHoldMs(delay)
      if (now - entry.since < hold) continue
      entry.sounded = true
      due.add(category)
    }
    for (const [id, entry] of seen) {
      // One that never sounded is dropped at once, so its hold starts over if it comes back
      if (!present.has(id) && (!entry.sounded || now - entry.last > FORGET_MS)) seen.delete(id)
    }
    primed = true
    return SOUND_CATEGORIES.map((c) => c.key).filter((k) => due.has(k))
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------------------------------------------

/** [frequency Hz, start s, length s] */
type Note = [number, number, number]

const TUNES: Record<SoundCategory, { wave: OscillatorType; notes: Note[] }> = {
  // Harsh, falling, three times: the one that must be noticed
  failed: { wave: 'square', notes: [0, 0.55, 1.1].flatMap((t): Note[] => [[880, t, 0.18], [587, t + 0.2, 0.28]]) },
  paused: { wave: 'triangle', notes: [[660, 0, 0.18], [660, 0.3, 0.18]] },
  offline: { wave: 'triangle', notes: [[523, 0, 0.22], [392, 0.24, 0.22], [262, 0.48, 0.4]] },
  lowUse: { wave: 'sine', notes: [[440, 0, 0.45], [330, 0.5, 0.6]] },
  warning: { wave: 'sine', notes: [[740, 0, 0.25]] },
  // Rising chime
  finished: { wave: 'sine', notes: [[523, 0, 0.2], [659, 0.15, 0.2], [784, 0.3, 0.45]] }
}

function tuneLength(category: SoundCategory) {
  return Math.max(...TUNES[category].notes.map(([, start, length]) => start + length))
}

export function useAlertPlayer(prefs: SoundPrefs) {
  /** True while the browser holds sound back until someone clicks or presses a key on the page */
  const blocked = ref(false)
  let context: AudioContext | null = null

  function audio() {
    if (typeof AudioContext === 'undefined') return null
    if (!context) {
      context = new AudioContext()
      context.onstatechange = () => (blocked.value = context?.state === 'suspended')
      blocked.value = context.state === 'suspended'
    }
    return context
  }

  /** Call from a click or key press: that is what lets the browser play */
  function unlock() {
    const ctx = audio()
    if (!ctx || ctx.state !== 'suspended') return Promise.resolve()
    return ctx.resume().then(
      () => void (blocked.value = false),
      () => undefined
    )
  }

  function play(categories: SoundCategory[]) {
    const ctx = audio()
    if (!ctx || ctx.state !== 'running' || !prefs.volume) return
    let at = ctx.currentTime + 0.05
    for (const category of categories) {
      const { wave, notes } = TUNES[category]
      // Square waves carry far more energy than sines at the same gain
      const peak = (prefs.volume / 100) * (wave === 'square' ? 0.25 : 0.6)
      for (const [frequency, start, length] of notes) {
        const oscillator = ctx.createOscillator()
        const gain = ctx.createGain()
        oscillator.type = wave
        oscillator.frequency.value = frequency
        gain.gain.setValueAtTime(0.0001, at + start)
        gain.gain.exponentialRampToValueAtTime(peak, at + start + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, at + start + length)
        oscillator.connect(gain).connect(ctx.destination)
        oscillator.start(at + start)
        oscillator.stop(at + start + length)
      }
      at += tuneLength(category) + 0.35
    }
  }

  function close() {
    if (context) {
      context.onstatechange = null
      void context.close()
      context = null
    }
  }

  return { blocked, unlock, play, close }
}
