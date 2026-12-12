import { reactive, watch } from 'vue'

/**
 * Settings for the Stream page: a view of the farm made for viewers at home (captured by OBS and sent to YouTube
 * over RTMP). Kept in this browser, and every one can also be set in the page's address, so an OBS browser source
 * gets the same look without opening the settings. Nothing here can show customer names, order numbers or engraving.
 */
export type StreamLayout = 'spotlight' | 'grid'

export interface StreamPrefs {
  layout: StreamLayout
  title: string
  subtitle: string
  /** Seconds each printer stays in the spotlight */
  rotateSeconds: number
  /** Most printers in the grid; each tile is one camera stream */
  maxTiles: number
  /** Printers that are on but not printing, shown as "waiting for the next print" */
  showIdle: boolean
  /** Paused printers, shown as "taking a short break" without the printer's reason */
  showPaused: boolean
  /** The website product's name (never the customer, order or engraving) */
  showProduct: boolean
  /** The printer's file name: off by default, file names can carry customer details */
  showFileName: boolean
  showThumbnail: boolean
  showProgress: boolean
  showTimeLeft: boolean
  showLayers: boolean
  showFilament: boolean
  showTemperatures: boolean
  showClock: boolean
  showHeader: boolean
  showTicker: boolean
  /** A banner when a print finishes */
  celebrate: boolean
  /** Put a printer in the spotlight for its last few minutes */
  featureFinishing: boolean
  /** Cameras on the spotlight's side list too; off sends one camera stream at a time */
  sideCameras: boolean
}

export const STREAM_DEFAULTS: StreamPrefs = {
  layout: 'spotlight',
  title: 'Live from the print farm',
  subtitle: '',
  rotateSeconds: 30,
  maxTiles: 6,
  showIdle: false,
  showPaused: true,
  showProduct: true,
  showFileName: false,
  showThumbnail: true,
  showProgress: true,
  showTimeLeft: true,
  showLayers: true,
  showFilament: true,
  showTemperatures: false,
  showClock: true,
  showHeader: true,
  showTicker: true,
  celebrate: true,
  featureFinishing: true,
  sideCameras: false
}

const KEY = 'stream.prefs.v1'

function read(): Partial<StreamPrefs> {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Partial<StreamPrefs>) : {}
  } catch {
    return {}
  }
}

/** Settings given in the address (?layout=grid&showIdle=1&title=...), typed like the defaults */
export function prefsFromQuery(query: Record<string, unknown>): Partial<StreamPrefs> {
  const out: Partial<StreamPrefs> = {}
  for (const key of Object.keys(STREAM_DEFAULTS) as (keyof StreamPrefs)[]) {
    const raw = query[key]
    const value = Array.isArray(raw) ? raw[0] : raw
    if (typeof value !== 'string') continue
    const def = STREAM_DEFAULTS[key]
    if (typeof def === 'boolean') (out as any)[key] = value === '1' || value === 'true'
    else if (typeof def === 'number') {
      const n = Number(value)
      if (Number.isFinite(n) && n > 0) (out as any)[key] = n
    } else if (key === 'layout') {
      if (value === 'spotlight' || value === 'grid') out.layout = value
    } else (out as any)[key] = value
  }
  return out
}

/** The address that opens this page with these settings, for an OBS browser source */
export function prefsToQuery(prefs: StreamPrefs): Record<string, string> {
  const out: Record<string, string> = {}
  for (const key of Object.keys(STREAM_DEFAULTS) as (keyof StreamPrefs)[]) {
    const v = prefs[key]
    if (v === STREAM_DEFAULTS[key]) continue
    out[key] = typeof v === 'boolean' ? (v ? '1' : '0') : String(v)
  }
  return out
}

export function useStreamPrefs(query: Record<string, unknown>) {
  const prefs = reactive<StreamPrefs>({ ...STREAM_DEFAULTS, ...read(), ...prefsFromQuery(query) })
  watch(
    prefs,
    (v) => {
      try {
        localStorage.setItem(KEY, JSON.stringify(v))
      } catch {
        // private mode: settings just don't stick
      }
    },
    { deep: true }
  )
  function reset() {
    Object.assign(prefs, STREAM_DEFAULTS)
  }
  return { prefs, reset }
}
