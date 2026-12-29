<template>
  <div
    ref="rootRef"
    class="st-root"
    :class="{ 'hide-cursor': !pointerActive && !settingsOpen }"
    @mousemove="wake"
    @keydown="onKey"
    tabindex="0"
  >
    <!-- A fixed 1920×1080 stage, scaled to the window: OBS gets the same picture at any browser source size -->
    <div
      class="st-stage"
      :style="stageStyle"
    >
      <header
        v-if="prefs.showHeader"
        class="st-header"
      >
        <div class="st-live">
          <span class="st-live-dot" />LIVE
        </div>
        <div class="st-titles">
          <div class="st-title">{{ prefs.title }}</div>
          <div
            v-if="prefs.subtitle"
            class="st-subtitle"
          >{{ prefs.subtitle }}</div>
        </div>
        <div class="st-stats">
          <div class="st-stat">
            <span class="st-stat-n">{{ printingCount }}</span>
            <span class="st-stat-l">printing now</span>
          </div>
          <div
            v-if="finishedCount"
            class="st-stat"
          >
            <span class="st-stat-n">{{ finishedCount }}</span>
            <span class="st-stat-l">finished on stream</span>
          </div>
          <div
            v-if="prefs.showClock"
            class="st-clock"
          >{{ clock }}</div>
        </div>
      </header>

      <main class="st-main">
        <!-- Nothing to watch -->
        <div
          v-if="!shown.length"
          class="st-empty"
        >
          <div class="st-empty-icon">🖨️</div>
          <div class="st-empty-title">{{ loaded ? 'The printers are taking a breather' : 'Warming up the cameras…' }}</div>
          <div
            v-if="loaded"
            class="st-empty-sub"
          >New prints start all the time. Stick around!</div>
        </div>

        <!-- Spotlight: one big camera, the rest in a list beside it -->
        <div
          v-else-if="prefs.layout === 'spotlight' && featured"
          class="st-spotlight"
          :class="{ 'no-side': !sideList.length }"
        >
          <Transition
            name="st-fade"
            mode="out-in"
          >
            <section
              :key="featured.printerId"
              class="st-feature"
            >
              <div class="st-cam">
                <img
                  v-if="cameraSrc(featured) && !cameraFailed[featured.printerId]"
                  :src="cameraSrc(featured)"
                  :alt="`${featured.name} camera`"
                  class="st-cam-img"
                  @error="onCameraError(featured)"
                />
                <img
                  v-else-if="thumbnails[featured.printerId]"
                  :src="thumbnails[featured.printerId]"
                  alt=""
                  class="st-cam-img is-preview"
                />
                <div
                  v-else
                  class="st-cam-none"
                >📷</div>
                <img
                  v-if="prefs.showThumbnail && thumbnails[featured.printerId] && cameraSrc(featured) && !cameraFailed[featured.printerId]"
                  :src="thumbnails[featured.printerId]"
                  alt=""
                  class="st-pip"
                />
                <div
                  v-if="finishingSoon(featured)"
                  class="st-soon"
                >Almost done!</div>
              </div>
              <StreamInfo
                :printer="featured"
                :prefs="prefs"
                :now="now"
                big
              />
              <div
                v-if="rotation.length > 1"
                class="st-rotate"
              >
                <div
                  class="st-rotate-bar"
                  :style="{ animationDuration: `${prefs.rotateSeconds}s` }"
                />
              </div>
            </section>
          </Transition>

          <aside
            v-if="sideList.length"
            class="st-side"
          >
            <div class="st-side-head">Also on the printers</div>
            <div
              v-for="p in sideList"
              :key="p.printerId"
              class="st-side-item"
            >
              <div class="st-side-pic">
                <img
                  v-if="prefs.sideCameras && cameraSrc(p) && !cameraFailed[p.printerId]"
                  :src="cameraSrc(p)"
                  alt=""
                  @error="onCameraError(p)"
                />
                <img
                  v-else-if="thumbnails[p.printerId]"
                  :src="thumbnails[p.printerId]"
                  alt=""
                  class="is-preview"
                />
                <span v-else>🖨️</span>
              </div>
              <StreamInfo
                :printer="p"
                :prefs="prefs"
                :now="now"
              />
            </div>
          </aside>
        </div>

        <!-- Grid: a camera per printer -->
        <div
          v-else
          class="st-grid"
          :style="gridStyle"
        >
          <section
            v-for="p in gridList"
            :key="p.printerId"
            class="st-tile"
          >
            <div class="st-cam">
              <img
                v-if="cameraSrc(p) && !cameraFailed[p.printerId]"
                :src="cameraSrc(p)"
                :alt="`${p.name} camera`"
                class="st-cam-img"
                @error="onCameraError(p)"
              />
              <img
                v-else-if="thumbnails[p.printerId]"
                :src="thumbnails[p.printerId]"
                alt=""
                class="st-cam-img is-preview"
              />
              <div
                v-else
                class="st-cam-none"
              >📷</div>
              <div
                v-if="finishingSoon(p)"
                class="st-soon"
              >Almost done!</div>
            </div>
            <StreamInfo
              :printer="p"
              :prefs="prefs"
              :now="now"
            />
          </section>
        </div>
      </main>

      <!-- Ticker: what finished while we were live -->
      <footer
        v-if="prefs.showTicker && tickerText"
        class="st-ticker"
      >
        <span class="st-ticker-label">Just finished</span>
        <div class="st-ticker-track">
          <span
            class="st-ticker-text"
            :style="{ animationDuration: `${Math.max(20, tickerText.length * 0.25)}s` }"
          >{{ tickerText }}</span>
        </div>
      </footer>

      <!-- A print just finished -->
      <Transition name="st-pop">
        <div
          v-if="celebration"
          :key="celebration.id"
          class="st-celebrate"
        >
          <div class="st-confetti">
            <span
              v-for="n in 24"
              :key="n"
              :style="confettiStyle(n)"
            />
          </div>
          <div class="st-celebrate-card">
            <div class="st-celebrate-emoji">🎉</div>
            <div class="st-celebrate-title">Print finished!</div>
            <div class="st-celebrate-sub">{{ celebration.text }}</div>
          </div>
        </div>
      </Transition>
    </div>

    <!-- Settings: only for whoever sets up the stream; the button hides when the mouse is still -->
    <button
      v-show="pointerActive || settingsOpen"
      type="button"
      class="st-gear"
      title="Stream settings (S)"
      @click="settingsOpen = !settingsOpen"
    >
      <v-icon icon="tune" />
    </button>

    <v-navigation-drawer
      v-model="settingsOpen"
      location="right"
      temporary
      width="380"
      class="st-settings"
    >
      <div class="pa-4">
        <div class="d-flex align-center mb-2">
          <strong class="text-subtitle-1">Stream settings</strong>
          <v-spacer />
          <v-btn
            icon="close"
            size="small"
            variant="text"
            @click="settingsOpen = false"
          />
        </div>
        <p class="text-caption text-medium-emphasis mb-4">
          Viewers never see customer names, order numbers, engraving, alerts or controls. Press S or move the mouse to
          open this; it stays out of the picture otherwise.
        </p>

        <v-text-field
          v-model="prefs.title"
          label="Title"
          density="compact"
          variant="outlined"
          hide-details
          class="mb-3"
        />
        <v-text-field
          v-model="prefs.subtitle"
          label="Subtitle (e.g. your website)"
          density="compact"
          variant="outlined"
          hide-details
          class="mb-3"
        />

        <div class="st-set-label">Layout</div>
        <v-btn-toggle
          v-model="prefs.layout"
          mandatory
          density="compact"
          variant="outlined"
          divided
          class="w-100 mb-3"
        >
          <v-btn
            value="spotlight"
            class="flex-grow-1"
          >Spotlight</v-btn>
          <v-btn
            value="grid"
            class="flex-grow-1"
          >Grid</v-btn>
        </v-btn-toggle>

        <v-select
          v-if="prefs.layout === 'spotlight'"
          v-model="prefs.rotateSeconds"
          :items="[10, 15, 20, 30, 45, 60, 120]"
          label="Seconds per printer in the spotlight"
          density="compact"
          variant="outlined"
          hide-details
          class="mb-3"
        />
        <v-select
          v-else
          v-model="prefs.maxTiles"
          :items="[1, 2, 3, 4, 6, 8, 9, 12]"
          label="Most printers in the grid"
          density="compact"
          variant="outlined"
          hide-details
          class="mb-3"
        />

        <div class="st-set-label">Which printers</div>
        <v-switch
          v-model="prefs.showPaused"
          label="Paused printers (no reason shown)"
          v-bind="switchProps"
        />
        <v-switch
          v-model="prefs.showIdle"
          label="Idle printers"
          v-bind="switchProps"
        />
        <v-switch
          v-if="prefs.layout === 'spotlight'"
          v-model="prefs.featureFinishing"
          label="Spotlight prints in their last 5 minutes"
          v-bind="switchProps"
        />
        <v-switch
          v-if="prefs.layout === 'spotlight'"
          v-model="prefs.sideCameras"
          label="Cameras in the side list (more bandwidth)"
          v-bind="switchProps"
        />

        <div class="st-set-label">On screen</div>
        <v-switch
          v-model="prefs.showProduct"
          label="Product name"
          v-bind="switchProps"
        />
        <v-switch
          v-model="prefs.showFileName"
          label="File name (may hold customer details)"
          v-bind="switchProps"
        />
        <v-switch
          v-model="prefs.showThumbnail"
          label="Model preview"
          v-bind="switchProps"
        />
        <v-switch
          v-model="prefs.showProgress"
          label="Progress"
          v-bind="switchProps"
        />
        <v-switch
          v-model="prefs.showTimeLeft"
          label="Time left"
          v-bind="switchProps"
        />
        <v-switch
          v-model="prefs.showLayers"
          label="Layers"
          v-bind="switchProps"
        />
        <v-switch
          v-model="prefs.showFilament"
          label="Filament colours"
          v-bind="switchProps"
        />
        <v-switch
          v-model="prefs.showTemperatures"
          label="Temperatures"
          v-bind="switchProps"
        />
        <v-switch
          v-model="prefs.showHeader"
          label="Header"
          v-bind="switchProps"
        />
        <v-switch
          v-model="prefs.showClock"
          label="Clock"
          v-bind="switchProps"
        />
        <v-switch
          v-model="prefs.showTicker"
          label="Just finished ticker"
          v-bind="switchProps"
        />
        <v-switch
          v-model="prefs.celebrate"
          label="Celebrate finished prints"
          v-bind="switchProps"
        />

        <div class="st-set-label mt-4">OBS</div>
        <p class="text-caption text-medium-emphasis mb-2">
          Add a Browser source of 1920 × 1080 with this address. It carries these settings, so the stream looks the same
          wherever it is opened. Log in once with Interact in OBS.
        </p>
        <div class="d-flex ga-2">
          <v-btn
            size="small"
            variant="tonal"
            prepend-icon="content_copy"
            @click="copyLink"
          >{{ copied ? 'Copied' : 'Copy OBS link' }}</v-btn>
          <v-btn
            size="small"
            variant="text"
            @click="reset"
          >Reset</v-btn>
        </div>
      </div>
    </v-navigation-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { FarmService, type LivePrinter } from '@/backend/farm.service'
import { useCameraStills } from '@/shared/camera-stills.composable'
import { isProxiedCameraSource } from '@/models/camera-streams/camera-stream'
import { useLiveThumbnails } from '@/shared/live-thumbnails.composable'
import { reloadApp, useAppUpdate } from '@/shared/app-update.composable'
import { clockTime, displayStatus } from './live/live-model'
import { prefsToQuery, useStreamPrefs } from './stream/stream-prefs'
import StreamInfo from './stream/StreamInfo.vue'

const route = useRoute()
const router = useRouter()
const { prefs, reset } = useStreamPrefs(route.query as Record<string, unknown>)

const rootRef = ref<HTMLElement>()
const printers = ref<LivePrinter[]>([])
const loaded = ref(false)
const now = ref(Date.now())
const cameraFailed = reactive<Record<number, boolean>>({})
const { thumbnails, update: updateThumbnail } = useLiveThumbnails()
/**
 * Stills, not video streams: these cameras send only one or two pictures a second, and a page open for weeks needs
 * what stills bring: fresh tickets, a feed that survives a server restart, and connections left for the page's data.
 */
const cameraStills = useCameraStills({ refreshMs: 500, maxInFlight: 3, whenHidden: true })

// ---- Which printers viewers see ----------------------------------------------------------------------------

const SOON_SECONDS = 5 * 60

function streamable(p: LivePrinter) {
  const s = displayStatus(p)
  if (s === 'printing' || s === 'heating') return true
  if (s === 'paused') return prefs.showPaused
  if (s === 'idle' || s === 'complete' || s === 'cancelled') return prefs.showIdle
  // errors, offline and disabled printers are never on stream
  return false
}

function isPrinting(p: LivePrinter) {
  const s = displayStatus(p)
  return s === 'printing' || s === 'heating'
}

function finishingSoon(p: LivePrinter) {
  return displayStatus(p) === 'printing' && p.remainingSeconds !== null && p.remainingSeconds <= SOON_SECONDS
}

/** Printing first, then paused, then idle; the farm's own order within each */
const shown = computed(() => {
  const rank = (p: LivePrinter) => (isPrinting(p) ? 0 : displayStatus(p) === 'paused' ? 1 : 2)
  return printers.value.filter(streamable).sort((a, b) => rank(a) - rank(b))
})

const printingCount = computed(() => printers.value.filter(isPrinting).length)

// ---- Spotlight rotation ------------------------------------------------------------------------------------

/** The spotlight cycles through printing printers; with none printing, through everything shown */
const rotation = computed(() => {
  const printing = shown.value.filter(isPrinting)
  return printing.length ? printing : shown.value
})
const featuredId = ref<number | null>(null)
let rotateTimer: ReturnType<typeof setTimeout> | undefined

const featured = computed(
  () => shown.value.find((p) => p.printerId === featuredId.value) ?? rotation.value[0] ?? null
)

function pickNext(): number | null {
  const list = rotation.value
  if (!list.length) return null
  // A print in its last minutes takes the spotlight, so viewers see it come off the bed
  const soon = prefs.featureFinishing ? list.filter(finishingSoon) : []
  const pool = soon.length ? soon : list
  const i = pool.findIndex((p) => p.printerId === featuredId.value)
  return pool[(i + 1) % pool.length].printerId
}

function nextFeatured() {
  featuredId.value = pickNext()
}

function scheduleRotate() {
  clearTimeout(rotateTimer)
  rotateTimer = setTimeout(() => {
    nextFeatured()
    scheduleRotate()
  }, prefs.rotateSeconds * 1000)
}

watch(() => prefs.rotateSeconds, scheduleRotate)

const sideList = computed(() => shown.value.filter((p) => p.printerId !== featured.value?.printerId).slice(0, 5))
const gridList = computed(() => shown.value.slice(0, prefs.maxTiles))

const gridStyle = computed(() => {
  const n = gridList.value.length
  const cols = n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4
  const rows = Math.ceil(n / cols)
  return { gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }
})

/** The cameras to keep fresh: those on screen, and the next one in the spotlight so it opens with a picture */
const watchedCameras = computed(() => {
  const ids = [featured.value?.printerId, pickNext()]
  const onScreen =
    prefs.layout === 'grid'
      ? gridList.value
      : shown.value.filter((p) => ids.includes(p.printerId) || (prefs.sideCameras && sideList.value.includes(p)))
  return onScreen.flatMap((p) => (p.camera && isProxiedCameraSource(p.camera.sourceType) ? [p.camera.id] : []))
})
watch(() => watchedCameras.value.join(), () => cameraStills.watchCameras(watchedCameras.value))

// ---- Finished prints: a banner and the ticker --------------------------------------------------------------

interface Finished {
  id: number
  text: string
}
const finished = ref<Finished[]>([])
const finishedCount = computed(() => finished.value.length)
const celebration = ref<Finished | null>(null)
let celebrateTimer: ReturnType<typeof setTimeout> | undefined
const lastState = new Map<number, string>()

function whatWasPrinted(p: LivePrinter) {
  const product = prefs.showProduct ? p.order?.units.find((u) => u.itemName)?.itemName : null
  return product ? `${product} on ${p.name}` : p.name
}

function trackFinished() {
  for (const p of printers.value) {
    const before = lastState.get(p.printerId)
    const s = displayStatus(p)
    lastState.set(p.printerId, s)
    // Only a print seen running on stream that went to finished counts; a page load on a finished printer doesn't
    if ((before === 'printing' || before === 'heating') && s === 'complete') {
      const item = { id: Date.now() + p.printerId, text: whatWasPrinted(p) }
      finished.value = [item, ...finished.value].slice(0, 20)
      if (prefs.celebrate) {
        celebration.value = item
        clearTimeout(celebrateTimer)
        celebrateTimer = setTimeout(() => (celebration.value = null), 9000)
      }
    }
  }
}

const tickerText = computed(() =>
  finished.value.map((f) => `✔ ${f.text} at ${clockTime(f.id)}`).join('        ')
)

const CONFETTI = ['#ff5d8f', '#ffd166', '#06d6a0', '#4cc9f0', '#b388ff', '#ff9f1c']
function confettiStyle(n: number) {
  return {
    left: `${(n * 37) % 100}%`,
    background: CONFETTI[n % CONFETTI.length],
    animationDelay: `${(n % 8) * 0.12}s`,
    animationDuration: `${2.4 + (n % 5) * 0.3}s`
  }
}

// ---- Data -------------------------------------------------------------------------------------------------

// OBS keeps this page open for weeks: take a new version by itself
useAppUpdate(() => {
  if (!document.fullscreenElement) reloadApp()
})

let pollTimer: ReturnType<typeof setInterval> | undefined
let clockTimer: ReturnType<typeof setInterval> | undefined
let cameraRetryTimer: ReturnType<typeof setInterval> | undefined
let polling = false

async function poll() {
  if (polling) return
  polling = true
  try {
    printers.value = await FarmService.listLive(15_000)
    for (const p of printers.value) {
      void updateThumbnail(p)
    }
    trackFinished()
    if (featuredId.value === null || !rotation.value.some((p) => p.printerId === featuredId.value)) nextFeatured()
  } catch (e) {
    // Viewers keep the last picture; the next poll tries again
    console.warn('[StreamView] poll failed', e)
  } finally {
    loaded.value = true
    polling = false
  }
}

function cameraSrc(p: LivePrinter) {
  if (!p.camera) return ''
  if (!isProxiedCameraSource(p.camera.sourceType)) return p.camera.streamURL ?? ''
  return cameraStills.down.value[p.camera.id] ? '' : (cameraStills.frames.value[p.camera.id] ?? '')
}

/** Only a directly linked camera fails here; relayed ones are retried by useCameraStills */
function onCameraError(p: LivePrinter) {
  if (p.camera && !isProxiedCameraSource(p.camera.sourceType)) cameraFailed[p.printerId] = true
}

/** A stream runs for hours: a camera that dropped gets another try every half minute */
function retryFailedCameras() {
  for (const id of Object.keys(cameraFailed)) delete cameraFailed[Number(id)]
}

const clock = computed(() => clockTime(now.value))

// ---- Stage scaling ----------------------------------------------------------------------------------------

const STAGE_W = 1920
const STAGE_H = 1080
const viewport = reactive({ w: window.innerWidth, h: window.innerHeight })
function onResize() {
  viewport.w = window.innerWidth
  viewport.h = window.innerHeight
}
const stageStyle = computed(() => {
  const scale = Math.min(viewport.w / STAGE_W, viewport.h / STAGE_H)
  return {
    width: `${STAGE_W}px`,
    height: `${STAGE_H}px`,
    transform: `translate(-50%, -50%) scale(${scale})`
  }
})

// ---- Settings, pointer ------------------------------------------------------------------------------------

const settingsOpen = ref(false)
const pointerActive = ref(false)
let pointerTimer: ReturnType<typeof setTimeout> | undefined
function wake() {
  pointerActive.value = true
  clearTimeout(pointerTimer)
  pointerTimer = setTimeout(() => (pointerActive.value = false), 2500)
}

function onKey(e: KeyboardEvent) {
  const target = e.target as HTMLElement
  if (target.closest('input, textarea')) return
  if (e.key === 's' || e.key === 'S') settingsOpen.value = !settingsOpen.value
  if (e.key === 'Escape') settingsOpen.value = false
}

const switchProps = { color: 'success', density: 'compact', hideDetails: true, inset: true } as const

const copied = ref(false)
async function copyLink() {
  const href = router.resolve({ path: route.path, query: prefsToQuery(prefs) }).href
  const url = new URL(href, window.location.origin).toString()
  try {
    await navigator.clipboard.writeText(url)
  } catch {
    window.prompt('Copy this address into OBS', url)
  }
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}

onMounted(async () => {
  window.addEventListener('resize', onResize)
  rootRef.value?.focus()
  await poll()
  pollTimer = setInterval(poll, 5000)
  clockTimer = setInterval(() => (now.value = Date.now()), 5000)
  cameraRetryTimer = setInterval(retryFailedCameras, 30_000)
  scheduleRotate()
})

onUnmounted(() => {
  window.removeEventListener('resize', onResize)
  clearInterval(pollTimer)
  clearInterval(clockTimer)
  clearInterval(cameraRetryTimer)
  clearTimeout(rotateTimer)
  clearTimeout(celebrateTimer)
  clearTimeout(pointerTimer)
})
</script>

<style scoped>
.st-root {
  position: fixed;
  inset: 0;
  background: #0b0d12;
  overflow: hidden;
  outline: none;
  color: #f4f6fb;
  font-family: 'Inter', 'Segoe UI', system-ui, sans-serif;
}

.st-root.hide-cursor {
  cursor: none;
}

.st-stage {
  position: absolute;
  top: 50%;
  left: 50%;
  transform-origin: center;
  display: flex;
  flex-direction: column;
  padding: 28px 36px;
  gap: 22px;
  background:
    radial-gradient(1200px 600px at 10% -10%, rgba(255, 93, 143, 0.14), transparent 60%),
    radial-gradient(1000px 600px at 110% 110%, rgba(76, 201, 240, 0.12), transparent 60%),
    #0b0d12;
}

/* ---- Header ---- */
.st-header {
  display: flex;
  align-items: center;
  gap: 24px;
  flex: none;
}

.st-live {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 16px;
  border-radius: 10px;
  background: #e5243b;
  font-weight: 800;
  font-size: 24px;
  letter-spacing: 2px;
}

.st-live-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fff;
  animation: st-blink 1.4s ease-in-out infinite;
}

.st-titles {
  flex: 1;
  min-width: 0;
}

.st-title {
  font-size: 42px;
  font-weight: 800;
  line-height: 1.1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.st-subtitle {
  font-size: 22px;
  opacity: 0.7;
  margin-top: 2px;
}

.st-stats {
  display: flex;
  align-items: center;
  gap: 28px;
}

.st-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1;
}

.st-stat-n {
  font-size: 44px;
  font-weight: 800;
  color: #06d6a0;
}

.st-stat-l {
  font-size: 16px;
  opacity: 0.7;
  margin-top: 4px;
  text-transform: uppercase;
  letter-spacing: 1px;
}

.st-clock {
  font-size: 40px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  padding-left: 28px;
  border-left: 2px solid rgba(255, 255, 255, 0.15);
}

/* ---- Main ---- */
.st-main {
  flex: 1;
  min-height: 0;
  display: flex;
}

.st-main > * {
  flex: 1;
  min-width: 0;
}

.st-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.st-empty-icon {
  font-size: 120px;
  animation: st-bob 3s ease-in-out infinite;
}

.st-empty-title {
  font-size: 56px;
  font-weight: 800;
  margin-top: 16px;
}

.st-empty-sub {
  font-size: 30px;
  opacity: 0.7;
  margin-top: 8px;
}

/* Spotlight */
.st-spotlight {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 440px;
  gap: 24px;
  min-height: 0;
}

.st-spotlight.no-side {
  grid-template-columns: minmax(0, 1fr);
}

.st-feature {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-radius: 22px;
  overflow: hidden;
  background: #151922;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
}

.st-feature .st-cam {
  flex: 1;
}

/* Only as tall as its text: the camera gets the rest */
.st-feature > .si,
.st-tile > .si {
  flex: none;
}

.st-cam {
  position: relative;
  min-height: 0;
  background: #000;
  overflow: hidden;
}

.st-cam-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.st-cam-img.is-preview {
  object-fit: contain;
  background: radial-gradient(circle, #232a38, #0f1218);
}

.st-cam-none {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 80px;
  opacity: 0.4;
}

.st-pip {
  position: absolute;
  right: 22px;
  bottom: 22px;
  width: 220px;
  height: 220px;
  object-fit: contain;
  border-radius: 18px;
  background: rgba(15, 18, 24, 0.8);
  border: 2px solid rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(6px);
}

.st-soon {
  position: absolute;
  top: 20px;
  left: 20px;
  padding: 8px 18px;
  border-radius: 999px;
  background: #ffd166;
  color: #1b1b1b;
  font-weight: 800;
  font-size: 24px;
  animation: st-pulse 1.6s ease-in-out infinite;
}

.st-rotate {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 4px;
  background: rgba(255, 255, 255, 0.08);
}

.st-rotate-bar {
  height: 100%;
  background: linear-gradient(90deg, #ff5d8f, #ffd166);
  animation: st-grow linear forwards;
}

.st-side {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
  overflow: hidden;
}

.st-side-head {
  font-size: 20px;
  text-transform: uppercase;
  letter-spacing: 2px;
  opacity: 0.6;
  font-weight: 700;
}

.st-side-item {
  display: flex;
  gap: 14px;
  align-items: stretch;
  padding: 12px;
  border-radius: 16px;
  background: #151922;
}

.st-side-pic {
  flex: none;
  width: 130px;
  height: 130px;
  border-radius: 12px;
  overflow: hidden;
  background: #0f1218;
  display: grid;
  place-items: center;
  font-size: 44px;
}

.st-side-pic img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.st-side-pic img.is-preview {
  object-fit: contain;
}

/* Grid */
.st-grid {
  display: grid;
  gap: 20px;
  min-height: 0;
}

.st-tile {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-radius: 18px;
  overflow: hidden;
  background: #151922;
}

.st-tile .st-cam {
  flex: 1;
}

/* ---- Ticker ---- */
.st-ticker {
  flex: none;
  display: flex;
  align-items: center;
  gap: 18px;
  height: 56px;
  border-radius: 14px;
  background: #151922;
  overflow: hidden;
}

.st-ticker-label {
  flex: none;
  height: 100%;
  display: flex;
  align-items: center;
  padding: 0 20px;
  background: #06d6a0;
  color: #06261c;
  font-weight: 800;
  font-size: 22px;
  text-transform: uppercase;
  letter-spacing: 1px;
}

.st-ticker-track {
  flex: 1;
  overflow: hidden;
  white-space: nowrap;
}

.st-ticker-text {
  display: inline-block;
  padding-left: 100%;
  font-size: 24px;
  font-weight: 600;
  animation: st-marquee linear infinite;
}

/* ---- Celebration ---- */
.st-celebrate {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  pointer-events: none;
}

.st-celebrate-card {
  position: relative;
  padding: 40px 80px;
  border-radius: 28px;
  text-align: center;
  background: linear-gradient(135deg, rgba(255, 93, 143, 0.95), rgba(255, 159, 28, 0.95));
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.6);
}

.st-celebrate-emoji {
  font-size: 100px;
  line-height: 1;
}

.st-celebrate-title {
  font-size: 72px;
  font-weight: 900;
  margin-top: 8px;
}

.st-celebrate-sub {
  font-size: 34px;
  font-weight: 600;
  margin-top: 6px;
}

.st-confetti {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

.st-confetti span {
  position: absolute;
  top: -40px;
  width: 16px;
  height: 26px;
  border-radius: 4px;
  animation: st-fall ease-in infinite;
}

/* ---- Settings button ---- */
.st-gear {
  position: fixed;
  top: 16px;
  right: 16px;
  z-index: 2001;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: rgba(21, 25, 34, 0.9);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.st-set-label {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 1px;
  opacity: 0.6;
  margin: 8px 0 4px;
}

/* ---- Motion ---- */
.st-fade-enter-active,
.st-fade-leave-active {
  transition: opacity 0.6s ease, transform 0.6s ease;
}

.st-fade-enter-from {
  opacity: 0;
  transform: scale(1.02);
}

.st-fade-leave-to {
  opacity: 0;
}

.st-pop-enter-active,
.st-pop-leave-active {
  transition: opacity 0.5s ease, transform 0.5s cubic-bezier(0.2, 1.4, 0.4, 1);
}

.st-pop-enter-from,
.st-pop-leave-to {
  opacity: 0;
  transform: scale(0.8);
}

@keyframes st-blink {
  50% {
    opacity: 0.25;
  }
}

@keyframes st-bob {
  50% {
    transform: translateY(-14px);
  }
}

@keyframes st-pulse {
  50% {
    transform: scale(1.08);
  }
}

@keyframes st-grow {
  from {
    width: 0;
  }
  to {
    width: 100%;
  }
}

@keyframes st-marquee {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-100%);
  }
}

@keyframes st-fall {
  to {
    transform: translateY(1200px) rotate(720deg);
  }
}
</style>
