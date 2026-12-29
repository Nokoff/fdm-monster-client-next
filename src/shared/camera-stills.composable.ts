import { onUnmounted, ref, watch } from 'vue'
import { CameraStreamService } from '@/backend/camera-stream.service'
import { getBaseUri } from '@/shared/http-client'
import { socketState } from '@/shared/socketio.service'

/** Pause between one still of a camera arriving and asking for its next */
const REFRESH_MS = 1500
/** A browser allows about six connections to the server over http: stills must leave most of them free */
const MAX_IN_FLIGHT = 2
/** The server gives up on a silent camera after 12 seconds */
const FETCH_TIMEOUT_MS = 15_000
const FAILURES_BEFORE_DOWN = 3
/** A camera that is down is tried again this often */
const RETRY_DOWN_MS = 30_000
/** Server tickets last ten minutes */
const TICKET_MAX_AGE_MS = 5 * 60_000

export interface CameraStillsOptions {
  refreshMs?: number
  maxInFlight?: number
  /** Keep going in a hidden tab, for a page that is being captured */
  whenHidden?: boolean
}

interface Camera {
  id: number
  nextAt: number
  busy: boolean
  failures: number
  ticket?: { path: string; at: number }
  /** The object URL before the current one, kept until the picture on screen has moved on */
  oldUrl?: string
}

/**
 * Still pictures from the cameras the server relays, refreshed in turn. A live stream per card
 * would hold a connection open each, and a handful of them leave none for the page's own requests.
 */
export function useCameraStills({
  refreshMs = REFRESH_MS,
  maxInFlight = MAX_IN_FLIGHT,
  whenHidden = false
}: CameraStillsOptions = {}) {
  const frames = ref<Record<number, string>>({})
  const down = ref<Record<number, boolean>>({})
  const cameras = new Map<number, Camera>()
  let timer: ReturnType<typeof setInterval> | undefined

  function drop(camera: Camera) {
    cameras.delete(camera.id)
    if (camera.oldUrl) URL.revokeObjectURL(camera.oldUrl)
    if (frames.value[camera.id]) URL.revokeObjectURL(frames.value[camera.id])
    delete frames.value[camera.id]
    delete down.value[camera.id]
  }

  async function fetchStill(camera: Camera) {
    camera.busy = true
    try {
      if (!camera.ticket || Date.now() - camera.ticket.at >= TICKET_MAX_AGE_MS) {
        const ticket = await CameraStreamService.getCameraTicket(camera.id)
        camera.ticket = { path: ticket.snapshotUrl, at: Date.now() }
      }
      const base = (await getBaseUri()).replace(/\/+$/, '')
      const res = await fetch(`${base}/${camera.ticket.path.replace(/^\/+/, '')}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
      })
      if (!res.ok) {
        // A restarted server has forgotten every ticket
        if (res.status === 401) camera.ticket = undefined
        throw new Error(`HTTP ${res.status}`)
      }
      const blob = await res.blob()
      if (cameras.get(camera.id) !== camera) return
      if (camera.oldUrl) URL.revokeObjectURL(camera.oldUrl)
      camera.oldUrl = frames.value[camera.id]
      frames.value[camera.id] = URL.createObjectURL(blob)
      camera.failures = 0
      delete down.value[camera.id]
      camera.nextAt = Date.now() + refreshMs
    } catch {
      if (cameras.get(camera.id) !== camera || serverAway()) return
      camera.failures++
      const isDown = camera.failures >= FAILURES_BEFORE_DOWN
      if (isDown) down.value[camera.id] = true
      camera.nextAt = Date.now() + (isDown ? RETRY_DOWN_MS : refreshMs)
    } finally {
      camera.busy = false
    }
  }

  const serverAway = () => socketState.setup && !socketState.connected

  function tick() {
    // The server is away, not the cameras: keep the last pictures
    if (serverAway()) return
    // Nobody is looking: leave the connections and the cameras alone
    if (!whenHidden && document.visibilityState === 'hidden') return
    const busy = [...cameras.values()].filter((c) => c.busy)
    let free = maxInFlight - busy.length
    // One silent camera at a time, so the others keep refreshing while it times out
    let failingBusy = busy.some((c) => c.failures > 0)
    const due = [...cameras.values()]
      .filter((c) => !c.busy && c.nextAt <= Date.now())
      .sort((a, b) => a.nextAt - b.nextAt)
    for (const camera of due) {
      if (free <= 0) break
      if (camera.failures > 0) {
        if (failingBusy) continue
        failingBusy = true
      }
      free--
      void fetchStill(camera)
    }
  }

  /** The cameras to keep refreshing; others are forgotten */
  function watchCameras(ids: number[]) {
    for (const camera of [...cameras.values()]) {
      if (!ids.includes(camera.id)) drop(camera)
    }
    for (const id of ids) {
      if (!cameras.has(id)) cameras.set(id, { id, nextAt: 0, busy: false, failures: 0 })
    }
    timer ??= setInterval(tick, 250)
    tick()
  }

  function retry(id: number) {
    const camera = cameras.get(id)
    if (!camera) return
    camera.failures = 0
    camera.ticket = undefined
    camera.nextAt = 0
    delete down.value[id]
    tick()
  }

  // Back again: carry on at once, also with cameras that failed while the connection was going
  watch(
    () => socketState.connected,
    (connected) => connected && [...cameras.keys()].forEach(retry)
  )

  onUnmounted(() => {
    clearInterval(timer)
    for (const camera of [...cameras.values()]) drop(camera)
  })

  return { frames, down, watchCameras, retry }
}
