import { onMounted, onUnmounted, ref, watch } from 'vue'
import { socketState } from './socketio.service'

/**
 * Notices that the server serves a newer web app than the one running here. The farm server updates itself, while a
 * wall screen or an open tab would run the old page for weeks.
 */

const CHECK_MS = 5 * 60_000
const RELOAD_KEY = 'app.reloadedAt'
const RELOAD_GAP_MS = 60_000

/** The app's own script: its name holds a hash of the build */
export function entryScript(html: Document) {
  return html.querySelector('script[type="module"][src]')?.getAttribute('src') ?? null
}

/** Reloads the page, at most once a minute, so a page that stays broken is not reloaded over and over */
export function reloadApp() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOAD_KEY) ?? 0) < RELOAD_GAP_MS) return false
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch {
    // Without storage nothing stops a loop
    return false
  }
  window.location.reload()
  return true
}

/** `onReady` runs at every check once a newer version is there, so it can wait for a good moment to reload */
export function useAppUpdate(onReady?: () => void) {
  const updateReady = ref(false)
  const running = entryScript(document)
  let timer: ReturnType<typeof setInterval> | undefined

  async function check() {
    if (!running) return
    try {
      const res = await fetch('/index.html', { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
      if (!res.ok) return
      const served = entryScript(new DOMParser().parseFromString(await res.text(), 'text/html'))
      // No script: a proxy's error or sign-in page, not the app
      updateReady.value = !!served && served !== running
      if (updateReady.value) onReady?.()
    } catch {
      // The server may be restarting for the update: the next check tells
    }
  }

  // Connected again: the server may have restarted with an update
  watch(() => socketState.connected, (connected) => connected && void check())
  onMounted(() => (timer = setInterval(() => void check(), CHECK_MS)))
  onUnmounted(() => clearInterval(timer))
  return { updateReady }
}
