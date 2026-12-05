<template>
  <div
    ref="rootRef"
    class="live-root"
    :class="{ 'live-fullscreen': isFullscreen }"
  >
    <div class="d-flex align-center flex-wrap ga-2 px-4 pt-3 pb-2">
      <div class="text-h6 font-weight-bold">Live</div>
      <v-chip
        v-for="c in counts"
        :key="c.label"
        size="small"
        :color="c.color"
        variant="tonal"
      >
        {{ c.value }} {{ c.label }}
      </v-chip>
      <v-spacer />
      <span class="text-caption text-medium-emphasis mr-2">
        {{ clock }}<span v-if="lastError"> · <span class="text-error">{{ lastError }}</span></span>
      </span>
      <v-btn-toggle
        v-model="columns"
        density="compact"
        variant="outlined"
        divided
        mandatory
      >
        <v-btn
          v-for="n in [1, 2, 3, 4]"
          :key="n"
          :value="n"
          size="small"
        >{{ n }}</v-btn>
      </v-btn-toggle>
      <v-btn
        :icon="isFullscreen ? 'fullscreen_exit' : 'fullscreen'"
        variant="tonal"
        size="small"
        title="Fullscreen (TV mode)"
        @click="toggleFullscreen"
      />
    </div>

    <div
      class="live-grid px-4 pb-4"
      :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }"
    >
      <v-card
        v-for="p in printers"
        :key="p.printerId"
        rounded="lg"
        class="live-card"
        :class="`state-${p.state}`"
      >
        <!-- Header -->
        <div class="d-flex align-center px-3 py-2 ga-2">
          <span class="state-dot" />
          <span class="text-subtitle-1 font-weight-bold text-truncate">{{ p.name }}</span>
          <v-spacer />
          <v-chip
            size="small"
            :color="stateColor(p.state)"
            variant="flat"
            class="font-weight-bold text-uppercase"
          >
            {{ stateLabel(p) }}
          </v-chip>
        </div>

        <!-- Camera / thumbnail -->
        <div class="media">
          <img
            v-if="cameraSrc(p) && !cameraFailed[p.printerId]"
            :src="cameraSrc(p)"
            alt="Camera"
            class="media-img"
            @error="onCameraError(p)"
          />
          <img
            v-else-if="thumbnails[p.printerId]"
            :src="thumbnails[p.printerId]"
            alt="Model preview"
            class="media-img media-thumb"
          />
          <div
            v-else
            class="media-empty"
          >
            <v-icon size="48">{{ p.online ? 'videocam_off' : 'cloud_off' }}</v-icon>
            <div class="text-caption mt-1">
              {{ !p.online ? (p.error ?? 'Printer offline') : cameraFailed[p.printerId] ? 'Camera not responding' : 'No camera' }}
            </div>
            <v-btn
              v-if="cameraFailed[p.printerId]"
              size="x-small"
              variant="text"
              class="mt-1"
              @click="retryCamera(p)"
            >
              Retry
            </v-btn>
          </div>
          <img
            v-if="cameraSrc(p) && !cameraFailed[p.printerId] && thumbnails[p.printerId]"
            :src="thumbnails[p.printerId]"
            alt=""
            class="thumb-badge"
          />

          <!-- Job overlay -->
          <div
            v-if="p.fileName"
            class="overlay"
          >
            <div class="text-body-2 font-weight-medium text-truncate">{{ cleanFileName(p.fileName) }}</div>
            <div class="d-flex align-center ga-2 mt-1">
              <v-progress-linear
                :model-value="p.progress ?? 0"
                :color="stateColor(p.state)"
                height="8"
                rounded
                bg-opacity="0.3"
              />
              <span class="text-body-2 font-weight-bold">{{ p.progress !== null ? `${Math.floor(p.progress)}%` : '' }}</span>
            </div>
            <div class="d-flex flex-wrap ga-3 text-caption mt-1">
              <span v-if="p.remainingSeconds !== null"><v-icon size="x-small">schedule</v-icon> {{ duration(p.remainingSeconds) }} left</span>
              <span v-if="p.remainingSeconds !== null && p.state === 'printing'">done ~{{ eta(p.remainingSeconds) }}</span>
              <span v-if="p.layer !== null && p.totalLayers">layer {{ p.layer }}/{{ p.totalLayers }}</span>
              <span v-if="p.elapsedSeconds">{{ duration(p.elapsedSeconds) }} elapsed</span>
            </div>
          </div>
        </div>

        <!-- Filament + temperatures -->
        <div class="px-3 py-2">
          <div
            v-if="p.filaments.length"
            class="d-flex flex-wrap ga-2 mb-2"
          >
            <div
              v-for="f in p.filaments"
              :key="f.label"
              class="slot"
              :class="{ 'slot-active': f.active, 'slot-empty': !f.loaded }"
              :title="slotTitle(f)"
            >
              <span
                class="swatch"
                :style="{ background: f.loaded && f.color ? f.color : 'transparent' }"
              >
                <v-icon
                  v-if="!f.loaded"
                  size="12"
                >block</v-icon>
              </span>
              <span class="text-caption">
                <span class="font-weight-bold">{{ f.label }}</span>
                <span v-if="f.type"> {{ f.type }}</span>
                <span v-if="f.remainingPercent !== null"> · {{ f.remainingPercent }}%</span>
              </span>
            </div>
          </div>
          <div class="d-flex flex-wrap ga-3 text-caption text-medium-emphasis">
            <span
              v-for="t in p.temperatures"
              :key="t.name"
              :class="{ 'text-warning': isHeating(t) }"
            >
              {{ t.name }} {{ t.current ?? '–' }}°<span v-if="t.target">/{{ t.target }}°</span>
            </span>
          </div>
          <div
            v-if="p.stateText"
            class="text-caption text-warning mt-1"
          >{{ p.stateText }}</div>
        </div>
      </v-card>
    </div>

    <div
      v-if="!printers.length && loaded"
      class="text-center text-medium-emphasis py-12"
    >
      No printers yet. Add them on the Printers page.
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { FarmService, LiveFilamentSlot, LivePrinter, LiveState } from '@/backend/farm.service'
import { useCameraSources } from '@/shared/camera-source.composable'

const rootRef = ref<HTMLElement>()
const printers = ref<LivePrinter[]>([])
const loaded = ref(false)
const lastError = ref<string | null>(null)
const columns = ref<number>(Number(localStorage.getItem('live.columns')) || 2)
const isFullscreen = ref(false)
const now = ref(Date.now())
const cameraFailed = reactive<Record<number, boolean>>({})
const thumbnails = reactive<Record<number, string>>({})
const thumbnailFile: Record<number, string> = {}
const cameraSources = useCameraSources()
const resolvedCameras = new Set<number>()
let pollTimer: ReturnType<typeof setInterval> | undefined
let clockTimer: ReturnType<typeof setInterval> | undefined

const clock = computed(() => new Date(now.value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))

const counts = computed(() => {
  const by = (s: LiveState[]) => printers.value.filter((p) => s.includes(p.state)).length
  return [
    { label: 'printing', value: by(['printing']), color: 'success' },
    { label: 'paused', value: by(['paused']), color: 'warning' },
    { label: 'idle', value: by(['idle', 'complete', 'cancelled']), color: 'info' },
    { label: 'offline / error', value: by(['offline', 'error', 'unknown']), color: 'error' }
  ].filter((c) => c.value > 0)
})

function stateColor(state: LiveState) {
  return (
    {
      printing: 'success',
      paused: 'warning',
      idle: 'info',
      complete: 'primary',
      cancelled: 'grey',
      error: 'error',
      offline: 'grey-darken-1',
      unknown: 'grey'
    } as Record<LiveState, string>
  )[state]
}

function stateLabel(p: LivePrinter) {
  if (!p.enabled && p.state === 'offline') return 'disabled'
  return p.state === 'complete' ? 'finished' : p.state
}

function duration(seconds: number) {
  const s = Math.max(0, Math.round(seconds))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d) return `${d}d ${h}h`
  if (h) return `${h}h ${m}m`
  return `${m}m`
}

function eta(remainingSeconds: number) {
  const done = new Date(now.value + remainingSeconds * 1000)
  const sameDay = done.toDateString() === new Date(now.value).toDateString()
  const time = done.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return sameDay ? time : `${done.toLocaleDateString([], { weekday: 'short' })} ${time}`
}

function cleanFileName(name: string) {
  return name.split('/').pop()!.replace(/\.(gcode\.3mf|3mf|gcode|bgcode)$/i, '')
}

function slotTitle(f: LiveFilamentSlot) {
  if (!f.loaded) return `${f.label}: empty`
  return [`${f.label}: ${f.name ?? f.type ?? 'filament'}`, f.color, f.active ? 'printing now' : null].filter(Boolean).join(' · ')
}

function isHeating(t: { current: number | null; target: number | null }) {
  return !!t.target && t.current !== null && Math.abs(t.target - t.current) > 5
}

function cameraSrc(p: LivePrinter) {
  if (!p.camera) return ''
  return cameraSources.srcFor({ id: p.camera.id, sourceType: p.camera.sourceType, streamURL: p.camera.streamURL ?? '' })
}

function onCameraError(p: LivePrinter) {
  cameraFailed[p.printerId] = true
}

async function retryCamera(p: LivePrinter) {
  if (!p.camera) return
  cameraFailed[p.printerId] = false
  await cameraSources.refresh({ id: p.camera.id, sourceType: p.camera.sourceType, streamURL: p.camera.streamURL ?? '' })
}

async function updateThumbnail(p: LivePrinter) {
  const key = p.hasThumbnail ? p.fileName ?? '' : ''
  if (thumbnailFile[p.printerId] === key) return
  thumbnailFile[p.printerId] = key
  if (thumbnails[p.printerId]) URL.revokeObjectURL(thumbnails[p.printerId])
  delete thumbnails[p.printerId]
  if (!key) return
  try {
    thumbnails[p.printerId] = await FarmService.getLiveThumbnailUrl(p.printerId)
  } catch {
    // no thumbnail available
  }
}

async function poll() {
  try {
    printers.value = await FarmService.listLive()
    lastError.value = null
    for (const p of printers.value) {
      if (p.camera && !resolvedCameras.has(p.camera.id)) {
        resolvedCameras.add(p.camera.id)
        void cameraSources.refresh({ id: p.camera.id, sourceType: p.camera.sourceType, streamURL: p.camera.streamURL ?? '' })
      }
      void updateThumbnail(p)
    }
  } catch (e: any) {
    lastError.value = 'Server not reachable'
  } finally {
    loaded.value = true
  }
}

async function toggleFullscreen() {
  if (!document.fullscreenElement) await rootRef.value?.requestFullscreen()
  else await document.exitFullscreen()
}

function onFullscreenChange() {
  isFullscreen.value = !!document.fullscreenElement
}

onMounted(async () => {
  document.addEventListener('fullscreenchange', onFullscreenChange)
  await poll()
  pollTimer = setInterval(poll, 5000)
  clockTimer = setInterval(() => (now.value = Date.now()), 15000)
})

onUnmounted(() => {
  clearInterval(pollTimer)
  clearInterval(clockTimer)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  Object.values(thumbnails).forEach((u) => URL.revokeObjectURL(u))
  localStorage.setItem('live.columns', String(columns.value))
})
</script>

<style scoped>
.live-root {
  min-height: 100%;
}

.live-fullscreen {
  background: rgb(var(--v-theme-background));
  overflow-y: auto;
}

.live-grid {
  display: grid;
  gap: 16px;
}

.live-card {
  border: 2px solid transparent;
  overflow: hidden;
}

.state-printing {
  border-color: rgba(var(--v-theme-success), 0.6);
}

.state-paused {
  border-color: rgba(var(--v-theme-warning), 0.8);
}

.state-error {
  border-color: rgba(var(--v-theme-error), 0.8);
}

.state-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: rgb(var(--v-theme-on-surface), 0.3);
  flex: none;
}

.state-printing .state-dot {
  background: rgb(var(--v-theme-success));
  animation: pulse 1.6s infinite;
}

.state-paused .state-dot {
  background: rgb(var(--v-theme-warning));
}

.state-error .state-dot {
  background: rgb(var(--v-theme-error));
}

@keyframes pulse {
  50% {
    opacity: 0.35;
  }
}

.media {
  position: relative;
  aspect-ratio: 16 / 9;
  background: #000;
}

.media-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.media-thumb {
  padding: 24px;
  background: radial-gradient(circle, #2a2f36, #111);
}

.media-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.5);
  text-align: center;
  padding: 8px;
}

.thumb-badge {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 64px;
  height: 64px;
  object-fit: contain;
  background: rgba(0, 0, 0, 0.55);
  border-radius: 8px;
  padding: 4px;
}

.overlay {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 28px 12px 8px;
  color: #fff;
  background: linear-gradient(transparent, rgba(0, 0, 0, 0.85));
}

.slot {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px 2px 3px;
  border-radius: 999px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.15);
}

.slot-active {
  border-color: rgb(var(--v-theme-success));
  box-shadow: 0 0 0 1px rgb(var(--v-theme-success));
}

.slot-empty {
  opacity: 0.5;
}

.swatch {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.35);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
</style>
