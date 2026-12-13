import { reactive, watch } from 'vue'

export type LiveFilter = 'all' | 'printing' | 'finished' | 'idle' | 'paused' | 'attention' | 'offline'
export type LiveSort = 'default' | 'name' | 'remaining' | 'progress' | 'severity'
export type LiveTheme = 'modern' | 'classic'
export type LiveDensity = 'compact' | 'standard' | 'detailed'

export interface LivePrefs {
  filter: LiveFilter
  /** printerType number, or null for every type */
  type: number | null
  sort: LiveSort
  theme: LiveTheme
  density: LiveDensity
  /** 0 = automatic from the screen width */
  columns: number
}

const KEY = 'live.prefs.v2'

const DEFAULTS: LivePrefs = { filter: 'all', type: null, sort: 'default', theme: 'modern', density: 'standard', columns: 0 }

function safeRead<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function safeWrite(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // private mode or storage full: preferences just don't stick
  }
}

/** Display preferences, remembered in this browser */
export function useLivePrefs() {
  const prefs = reactive<LivePrefs>({ ...DEFAULTS, ...(safeRead<Partial<LivePrefs>>(KEY) ?? {}) })
  watch(prefs, (v) => safeWrite(KEY, v), { deep: true })
  return prefs
}

const ACK_KEY = 'live.acks.v1'

/**
 * Acknowledged alerts, by alert id, remembered in this browser. Acknowledging only quiets an alert; it never resolves
 * it. Once an alert is gone (resolved), its acknowledgement is dropped so the same issue coming back shows again.
 */
export function useAlertAcks() {
  const acks = reactive<Record<string, number>>(safeRead<Record<string, number>>(ACK_KEY) ?? {})
  const save = () => safeWrite(ACK_KEY, acks)

  function ack(id: string) {
    acks[id] = Date.now()
    save()
  }

  function unack(id: string) {
    delete acks[id]
    save()
  }

  /** Forget acknowledgements of alerts that no longer exist */
  function prune(currentIds: Set<string>) {
    let changed = false
    for (const id of Object.keys(acks)) {
      if (!currentIds.has(id)) {
        delete acks[id]
        changed = true
      }
    }
    if (changed) save()
  }

  return { acks, ack, unack, prune }
}
