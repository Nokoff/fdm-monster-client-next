<template>
  <div
    ref="rootRef"
    class="live-root"
    :class="[`size-${size}`, { 'live-fullscreen': isFullscreen }]"
  >
    <div class="live-toolbar d-flex align-center flex-wrap ga-2 px-4 pt-3 pb-2">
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
      <span class="text-caption text-medium-emphasis d-none d-sm-inline">Size</span>
      <v-btn-toggle
        v-model="size"
        density="compact"
        variant="outlined"
        divided
        mandatory
      >
        <v-btn
          v-for="s in sizes"
          :key="s.value"
          :value="s.value"
          size="small"
          :title="s.title"
        >{{ s.value }}</v-btn>
      </v-btn-toggle>
      <!-- Phones always show one column -->
      <span
        v-if="!xs"
        class="text-caption text-medium-emphasis ml-1"
      >Columns</span>
      <v-btn-toggle
        v-if="!xs"
        v-model="columns"
        density="compact"
        variant="outlined"
        divided
        mandatory
      >
        <v-btn
          v-for="n in [1, 2, 3, 4, 5, 6]"
          :key="n"
          :value="n"
          size="small"
        >{{ n }}</v-btn>
      </v-btn-toggle>
      <v-btn
        v-if="!xs"
        :icon="isFullscreen ? 'fullscreen_exit' : 'fullscreen'"
        variant="tonal"
        size="small"
        title="Fullscreen (TV mode)"
        @click="toggleFullscreen"
      />
    </div>

    <!-- Overall farm status -->
    <div
      v-if="loaded"
      class="farm-status mx-4 mb-4"
      :class="`farm-${farmStatus.mode}`"
      role="status"
      aria-live="polite"
    >
      <v-icon
        class="farm-status-icon"
        :size="xs ? 32 : 56"
      >{{ { ok: 'check_circle', finished: 'task_alt', alert: 'warning' }[farmStatus.mode] }}</v-icon>
      <div class="flex-grow-1" style="min-width: 0">
        <div class="farm-status-label">Overall Farm Status</div>
        <div class="farm-status-title">{{ farmStatus.title }}</div>
        <div
          v-if="farmStatus.mode === 'ok'"
          class="farm-status-sub"
        >{{ farmStatus.subtitle }}</div>
        <div
          v-else
          class="d-flex flex-wrap ga-2 mt-2"
        >
          <button
            v-for="i in farmStatus.issues"
            :key="i.key"
            type="button"
            class="issue-pill"
            :class="{ 'issue-pill-next': i.next }"
            :title="i.detail ?? ''"
            @click="i.printerId !== null && scrollToPrinter(i.printerId)"
          >
            <span>
              <span class="font-weight-bold">{{ i.name }}</span> · {{ i.reason }}
              <span
                v-if="i.next"
                class="issue-hint"
              > → Print next: {{ suggestionLabel(i.next) }} ({{ swapText(i.next) }}<span
                v-for="m in i.next.missing"
                :key="m.color"
                class="swap-colour"
                :title="m.paletteName ?? m.color"
              ><span
                class="swatch swatch-missing"
                :style="{ background: m.color }"
              /></span>){{ i.next.needsSlicing ? ', needs slicing' : '' }}</span>
            </span>
            <img
              v-if="i.next && unitImages[i.next.ref]"
              :src="unitImages[i.next.ref]"
              alt=""
              class="next-image"
            />
          </button>
        </div>
      </div>
    </div>

    <div
      class="live-grid px-4 pb-4"
      :style="{ gridTemplateColumns: `repeat(${xs ? 1 : columns}, minmax(0, 1fr))` }"
    >
      <v-card
        v-for="p in printers"
        :key="p.printerId"
        rounded="lg"
        :id="`live-printer-${p.printerId}`"
        class="live-card"
        :class="[
          `state-${p.state}`,
          {
            'is-waiting': isWaiting(p),
            'is-finished': isFinished(p),
            'needs-attention': problemFor(p) && !isWaiting(p) && !isFinished(p),
            'has-pause-error': !!pauseError(p)
          }
        ]"
      >
        <!-- Header -->
        <div class="d-flex align-center px-3 py-2 ga-2 card-header">
          <span class="state-dot" />
          <span class="text-subtitle-1 font-weight-bold text-truncate">{{ p.name }}</span>
          <v-spacer />
          <span
            v-if="p.order"
            class="order-number text-body-2 font-weight-bold text-no-wrap"
            :title="orderTitle(p.order)"
          >
            <v-icon size="x-small">mdi:mdi-web</v-icon>
            #{{ p.order.orderNumber }}
          </span>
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
          <!-- The picture; on phones the job details sit below it instead of over it -->
          <div class="media-view">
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

          <!-- The printer stopped itself: say why, right across the camera -->
          <div
            v-if="pauseError(p)"
            class="pause-error"
            role="alert"
          >
            <v-icon class="pause-error-icon">error</v-icon>
            <div style="min-width: 0">
              <div class="pause-error-title">{{ pauseError(p)!.title }}</div>
              <div class="pause-error-message">{{ pauseError(p)!.message }}</div>
            </div>
          </div>

          <!-- Pause / resume -->
          <v-btn
            v-if="p.online && (p.state === 'printing' || p.state === 'paused')"
            class="job-control"
            size="small"
            variant="flat"
            :color="p.state === 'paused' ? 'success' : 'warning'"
            :prepend-icon="p.state === 'paused' ? 'play_arrow' : 'pause'"
            :loading="controlBusy[p.printerId]"
            :title="p.state === 'paused' ? 'Resume this print' : 'Pause this print'"
            @click="togglePause(p)"
          >
            {{ p.state === 'paused' ? 'Resume' : 'Pause' }}
          </v-btn>
          </div>

          <!-- Job overlay -->
          <div
            v-if="p.fileName"
            class="overlay"
          >
            <div class="text-body-2 font-weight-medium text-truncate">{{ cleanFileName(p.fileName) }}</div>
            <div
              v-if="p.order"
              class="order-line text-caption text-truncate"
              :title="orderTitle(p.order)"
            >
              <strong v-if="p.order.part">{{ p.order.part === 'base' ? 'Base' : 'Figurine' }} · </strong>
              {{ p.order.customerName }}
              <span v-if="p.order.units.length"> ·
                <template
                  v-for="(u, i) in p.order.units"
                  :key="u.ref"
                ><template v-if="i">, </template><a
                  v-if="u.operationsUrl"
                  :href="u.operationsUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="order-unit-link"
                  title="Open this unit on the Heartfelt Creations website (needs a website sign-in)"
                  @click.stop
                >{{ u.ref.replace(/^ORD-\d+-/, '#') }}<v-icon size="x-small">open_in_new</v-icon></a><template v-else>{{ u.ref.replace(/^ORD-\d+-/, '#') }}</template></template>
              </span>
              <span v-if="p.order.shipBy"> · ship by {{ p.order.shipBy }}</span>
            </div>
            <div
              v-for="w in unitWarnings(p)"
              :key="w.key"
              class="unit-warning text-caption"
              :class="`level-${w.level}`"
              :title="w.message"
            >
              <v-icon size="x-small">{{ w.level === 'info' ? 'info' : 'warning' }}</v-icon>
              {{ w.unit }}: {{ w.message }}
              <a
                v-if="w.url"
                :href="w.url"
                target="_blank"
                rel="noopener noreferrer"
                @click.stop
              >Open in Operations</a>
            </div>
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
              <span
                v-if="p.remainingSeconds !== null"
                :class="finishTier(p) ? ['time-left', `time-left-${finishTier(p)}`] : null"
              ><v-icon size="x-small">schedule</v-icon> {{ duration(p.remainingSeconds) }} left</span>
              <span v-if="p.remainingSeconds !== null && p.state === 'printing'">done ~{{ eta(p.remainingSeconds) }}</span>
              <span v-if="p.layer !== null && p.totalLayers">layer {{ p.layer }}/{{ p.totalLayers }}</span>
              <span v-if="p.elapsedSeconds">{{ duration(p.elapsedSeconds) }} elapsed</span>
            </div>
          </div>
        </div>

        <!-- Filament (left) + temperatures (right) -->
        <div class="card-footer">
          <div class="d-flex flex-wrap align-center ga-1 slots">
            <span
              v-if="p.singleColour && !shownSlots(p).length"
              class="text-caption text-medium-emphasis"
            >Single colour · no spool in the nozzle</span>
            <div
              v-for="f in shownSlots(p)"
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
          <div class="temps text-caption text-medium-emphasis">
            <span
              v-for="t in p.temperatures"
              :key="t.name"
              :class="{ 'text-warning': isHeating(t) }"
            >
              {{ t.name }} {{ t.current ?? '–' }}°<span v-if="t.target">/{{ t.target }}°</span>
            </span>
          </div>
        </div>
        <div
          v-if="suggestionsFor(p).length"
          class="next-prints px-3 py-2"
        >
          <div class="text-caption font-weight-bold text-uppercase text-medium-emphasis">Print next</div>
          <div
            v-for="s in suggestionsFor(p)"
            :key="s.ref"
            class="next-print text-caption"
          >
            <div class="next-print-body">
              <v-icon
                size="x-small"
                :color="s.missing.length ? 'warning' : 'success'"
              >{{ s.missing.length ? 'swap_horiz' : 'check_circle' }}</v-icon>
              <span class="font-weight-bold">{{ suggestionLabel(s) }}</span>
              <v-chip
                v-if="s.needsSlicing"
                size="x-small"
                color="amber"
                variant="flat"
                class="ml-1 font-weight-bold"
                title="Unsliced project: slice it for this printer before printing"
              >Needs slicing</v-chip>
              · {{ swapText(s) }}
              <span
                v-for="m in s.missing"
                :key="m.color"
                class="swap-colour"
                :title="m.paletteName ?? m.color"
              ><span
                class="swatch swatch-missing"
                :style="{ background: m.color }"
              /></span>
              <span v-if="s.shipBy"> · ship by {{ s.shipBy }}</span>
              <span class="next-print-actions">
                <v-btn
                  v-if="s.operationsUrl"
                  :href="s.operationsUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  size="x-small"
                  variant="tonal"
                  prepend-icon="open_in_new"
                  title="Open this unit on the Heartfelt Creations website (needs a website sign-in)"
                >Website</v-btn>
                <v-btn
                  size="x-small"
                  variant="tonal"
                  prepend-icon="download"
                  :loading="downloading === s.ref"
                  title="Download the 3MF print file"
                  @click="downloadFile(s)"
                >3MF</v-btn>
              </span>
            </div>
            <img
              v-if="unitImages[s.ref]"
              :src="unitImages[s.ref]"
              :alt="s.itemName ?? s.ref"
              class="next-image"
            />
          </div>
        </div>
        <div
          v-if="p.stateText"
          class="text-caption text-warning px-3 pb-2"
        >{{ p.stateText }}</div>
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
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useDisplay } from 'vuetify'
import { FarmService, LiveFilamentSlot, LivePrinter, LiveState } from '@/backend/farm.service'
import { useCameraSources } from '@/shared/camera-source.composable'
import { PrintersService } from '@/backend'
import { HeartfeltService, type FileOrderMatch, type NextPrintSuggestion } from '@/backend/heartfelt.service'

const rootRef = ref<HTMLElement>()
/** Phone width: one column, job details under the camera, compact banner */
const { xs } = useDisplay()
const printers = ref<LivePrinter[]>([])
const loaded = ref(false)
const lastError = ref<string | null>(null)
const columns = ref<number>(Number(localStorage.getItem('live.columns')) || 2)
const sizes = [
  { value: 'S', title: 'Small: short camera strip, compact text' },
  { value: 'M', title: 'Medium' },
  { value: 'L', title: 'Large: full 16:9 camera' }
] as const
type CardSize = (typeof sizes)[number]['value']
const size = ref<CardSize>((localStorage.getItem('live.size') as CardSize) || 'M')
watch(size, (v) => localStorage.setItem('live.size', v))
watch(columns, (v) => localStorage.setItem('live.columns', String(v)))
const isFullscreen = ref(false)
const now = ref(Date.now())
const cameraFailed = reactive<Record<number, boolean>>({})
const thumbnails = reactive<Record<number, string>>({})
const thumbnailFile: Record<number, string> = {}
const cameraSources = useCameraSources()
const resolvedCameras = new Set<number>()
let pollTimer: ReturnType<typeof setInterval> | undefined
let clockTimer: ReturnType<typeof setInterval> | undefined

/** What to print next on each printer, by colours already loaded. Refreshed at most every 20 s. */
const nextPrints = ref<Record<number, NextPrintSuggestion[]>>({})
let nextPrintsAt = 0
const NEXT_PRINT_STATES: LiveState[] = ['printing', 'paused', 'complete', 'idle']

async function loadNextPrints() {
  const wantsOne = printers.value.some((p) => p.enabled && p.online && NEXT_PRINT_STATES.includes(p.state))
  if (!wantsOne || Date.now() - nextPrintsAt < 20_000) return
  nextPrintsAt = Date.now()
  try {
    nextPrints.value = await HeartfeltService.nextPrints()
    loadUnitImages()
  } catch {
    // website integration not configured or unreachable: no suggestions
    nextPrints.value = {}
  }
}

/** Model pictures for the suggestions, by unit reference; '' while loading or when the file has none */
const unitImages = reactive<Record<string, string>>({})

function loadUnitImages() {
  // Only the suggestion a card shows
  for (const s of Object.values(nextPrints.value).flatMap((list) => list.slice(0, 1))) {
    if (s.ref in unitImages) continue
    unitImages[s.ref] = ''
    HeartfeltService.thumbnailUrl(s.ref)
      .then((url) => (unitImages[s.ref] = url))
      .catch(() => {
        // no picture in this file
      })
  }
}

/** At most one: the single best unit to print next on this printer */
function suggestionsFor(p: LivePrinter) {
  return NEXT_PRINT_STATES.includes(p.state) ? (nextPrints.value[p.printerId] ?? []).slice(0, 1) : []
}

const downloading = ref<string | null>(null)
async function downloadFile(s: NextPrintSuggestion) {
  downloading.value = s.ref
  try {
    await HeartfeltService.downloadFile(s.ref)
  } catch {
    lastError.value = `Could not download the 3MF for ${s.ref}`
  } finally {
    downloading.value = null
  }
}

function suggestionLabel(s: NextPrintSuggestion) {
  return `#${s.orderNumber} ${s.ref.replace(/^ORD-\d+-/, '#')}${s.itemName ? ` ${s.itemName}` : ''}`
}

/** The colours to swap in follow this text as round swatches */
function swapText(s: NextPrintSuggestion) {
  if (!s.neededColours) return 'No colour info'
  const base = `${s.matchedColours}/${s.neededColours} colours loaded`
  return s.missing.length ? `${base}, swap` : `${base}, no swaps`
}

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

/** Why a printer needs attention, or null when it is fine. Disabled printers are ignored. */
function problemFor(p: LivePrinter): string | null {
  if (!p.enabled) return null
  if (p.state === 'error') return p.stateText || p.error || 'Error'
  if (p.state === 'paused') {
    const why = p.stateMessage || p.stateText
    return why ? `Paused: ${why}` : 'Paused'
  }
  if (p.state === 'offline' || !p.online) return p.error || 'Offline'
  if (p.state === 'unknown') return 'Status unknown'
  // The website sent the unit back for a print fix, or it is printing before Ready to Print or an old file version
  const unitProblem = unitWarnings(p).find((w) => w.level !== 'info')
  if (unitProblem) return `${unitProblem.unit}: ${unitProblem.message}`
  // The farm should keep printing: a finished print is waiting on someone to clear the bed and start the next one
  if (p.state === 'complete') return FINISHED_REASON
  return null
}

/**
 * The printer paused itself (runout, fault) or stopped with an error: shown across the camera. A pause by a person
 * carries no message, so it gets no banner.
 */
function pauseError(p: LivePrinter): { title: string; message: string } | null {
  if (!p.online) return null
  if (p.state === 'paused' && p.stateMessage) {
    return { title: p.printerState === 'error' ? 'Paused: printer error' : 'Paused by the printer', message: p.stateMessage }
  }
  if (p.state === 'error') return { title: 'Printer error', message: p.stateText || p.error || 'The printer reported an error' }
  return null
}

const FINISHED_REASON ='Finished: clear the bed and start the next print'

/** Finished and otherwise fine: highlighted blue. A finished printer with a real problem stays red. */
function isFinished(p: LivePrinter): boolean {
  return problemFor(p) === FINISHED_REASON
}

/** Standing still but not broken: highlighted yellow. An idle printer with a real problem stays red. */
function isWaiting(p: LivePrinter): boolean {
  if (!p.enabled || !p.online) return false
  if (p.state === 'paused') return true
  return (p.state === 'idle' || p.state === 'cancelled') && !problemFor(p)
}

interface FarmIssue {
  key: string
  printerId: number | null
  name: string
  reason: string
  detail?: string
  /** What to do about it: the best next print for a finished printer */
  next?: NextPrintSuggestion
  /** Finished and otherwise fine: shown, but does not raise the alert */
  finished?: boolean
}

const farmStatus = computed(() => {
  const issues: FarmIssue[] = []
  if (lastError.value) {
    issues.push({ key: 'server', printerId: null, name: 'Server', reason: lastError.value })
  }
  for (const p of printers.value) {
    const reason = problemFor(p)
    if (!reason) continue
    issues.push({
      key: `p${p.printerId}`,
      printerId: p.printerId,
      name: p.name,
      reason,
      detail: reason,
      next: p.state === 'complete' ? suggestionsFor(p)[0] : undefined,
      finished: isFinished(p)
    })
  }
  const active = printers.value.filter((p) => p.enabled)
  const printing = active.filter((p) => p.state === 'printing').length
  // Finished printers are routine work, not trouble: they keep the banner calm (blue, not red)
  const alerts = issues.filter((i) => !i.finished)
  const finished = issues.length - alerts.length
  const mode: 'ok' | 'finished' | 'alert' = alerts.length ? 'alert' : finished ? 'finished' : 'ok'
  const n = alerts.filter((i) => i.printerId !== null).length
  return {
    mode,
    issues,
    title:
      mode === 'ok'
        ? 'All good: no printer needs attention'
        : mode === 'finished'
          ? `${finished} printer${finished === 1 ? '' : 's'} finished: ready for the next print`
          : n
            ? `Attention needed: ${n} printer${n === 1 ? '' : 's'}`
            : 'Attention needed',
    subtitle: [
      `${active.length} printer${active.length === 1 ? '' : 's'} online`,
      printing ? `${printing} printing` : null
    ]
      .filter(Boolean)
      .join(' · ')
  }
})

function scrollToPrinter(printerId: number) {
  document.getElementById(`live-printer-${printerId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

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

/** Highlight tier for the time-left pill once a print is in its last few hours */
function finishTier(p: LivePrinter) {
  if (p.state !== 'printing' || p.remainingSeconds === null) return null
  const s = p.remainingSeconds
  if (s <= 15 * 60) return 'final'
  if (s <= 60 * 60) return 'close'
  if (s <= 3 * 60 * 60) return 'soon'
  return null
}

function eta(remainingSeconds: number) {
  const done = new Date(now.value + remainingSeconds * 1000)
  const sameDay = done.toDateString() === new Date(now.value).toDateString()
  const time = done.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return sameDay ? time : `${done.toLocaleDateString([], { weekday: 'short' })} ${time}`
}

/** Website warnings for the units this printer is on, most serious first */
function unitWarnings(p: LivePrinter) {
  const rank = { error: 0, warning: 1, info: 2 }
  return (p.order?.units ?? [])
    .flatMap((u) =>
      (u.warnings ?? []).map((w) => ({
        ...w,
        key: `${u.ref}-${w.code}`,
        unit: u.ref.replace(/^ORD-\d+-/, '#'),
        url: u.operationsUrl
      }))
    )
    .sort((a, b) => rank[a.level] - rank[b.level])
}

function orderTitle(o: FileOrderMatch) {
  const units = o.units.map((u) => [u.ref, u.itemName, ...Object.values(u.personalisation ?? {})].filter(Boolean).join(' '))
  const how = o.matchedBy === 'ref' ? 'unit reference' : o.matchedBy === 'label' ? 'production label' : 'order number only'
  return [`Order ${o.orderNumber} for ${o.customerName} (matched by ${how})`, ...units].join('\n')
}

function cleanFileName(name: string) {
  return name.split('/').pop()!.replace(/\.(gcode\.3mf|3mf|gcode|bgcode)$/i, '')
}

/** A single-colour printer shows only the spool feeding the nozzle, not every AMS tray */
function shownSlots(p: LivePrinter) {
  return p.singleColour ? p.filaments.filter((f) => f.inNozzle) : p.filaments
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

const controlBusy = reactive<Record<number, boolean>>({})
async function togglePause(p: LivePrinter) {
  const resume = p.state === 'paused'
  controlBusy[p.printerId] = true
  try {
    if (resume) await PrintersService.resumePrintJob(p.printerId)
    else await PrintersService.pausePrintJob(p.printerId)
    // Show the new state straight away; the next poll confirms it
    p.state = resume ? 'printing' : 'paused'
    setTimeout(poll, 1500)
  } catch {
    lastError.value = `Could not ${resume ? 'resume' : 'pause'} ${p.name}`
  } finally {
    controlBusy[p.printerId] = false
  }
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
    void loadNextPrints()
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
  Object.values(unitImages).forEach((u) => u && URL.revokeObjectURL(u))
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

.state-error {
  border-color: rgba(var(--v-theme-error), 0.8);
}

/* Overall farm status banner */
.farm-status {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 18px 24px;
  border-radius: 14px;
  color: #fff;
}

.farm-ok {
  background: linear-gradient(135deg, #1b8a3a, #2e7d32);
  box-shadow: 0 4px 18px rgba(46, 125, 50, 0.35);
}

.farm-finished {
  background: linear-gradient(135deg, #1e88e5, #1565c0);
  box-shadow: 0 4px 18px rgba(30, 136, 229, 0.35);
}

.farm-alert {
  background: linear-gradient(135deg, #d32f2f, #b71c1c);
  animation: alert-glow 1.4s ease-in-out infinite;
}

@keyframes alert-glow {
  0%,
  100% {
    box-shadow: 0 0 0 0 rgba(229, 57, 53, 0.7);
  }
  50% {
    box-shadow: 0 0 0 10px rgba(229, 57, 53, 0);
  }
}

.farm-alert .farm-status-icon {
  animation: pulse 1s infinite;
}

.farm-status-label {
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  opacity: 0.85;
}

.farm-status-title {
  font-size: 1.9rem;
  font-weight: 800;
  line-height: 1.2;
}

.farm-status-sub {
  font-size: 1rem;
  opacity: 0.9;
}

.issue-pill {
  background: rgba(0, 0, 0, 0.25);
  border: 1px solid rgba(255, 255, 255, 0.5);
  color: #fff;
  border-radius: 999px;
  padding: 4px 14px;
  font-size: 0.95rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  text-align: left;
}

/* With a model picture on the right a full pill shape would clip into it */
.issue-pill-next {
  border-radius: 14px;
  padding-right: 6px;
}

.issue-pill .swatch-missing {
  border: 2px solid rgba(255, 255, 255, 0.85);
  width: 16px;
  height: 16px;
}

.issue-pill:hover {
  background: rgba(0, 0, 0, 0.4);
}

.size-S .farm-status {
  padding: 10px 16px;
  gap: 12px;
}

.size-S .farm-status-title {
  font-size: 1.4rem;
}

.live-card.needs-attention {
  border: 4px solid #d32f2f;
  box-shadow:
    0 0 0 2px rgba(211, 47, 47, 0.5),
    0 0 22px 4px rgba(211, 47, 47, 0.55);
}

/* Solid red header bar so a printer that needs someone stands out from across the room */
.live-card.needs-attention .card-header {
  background: #d32f2f;
  color: #fff;
}

.live-card.needs-attention .card-header .text-subtitle-1 {
  font-size: 1.15rem !important;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.live-card.needs-attention .card-header .state-dot {
  background: #fff;
}

.live-card.needs-attention .card-header .order-number {
  color: #fff;
}

/* Yellow for idle and paused printers */
.live-card.is-waiting {
  border: 4px solid #fdd835;
  box-shadow: 0 0 22px 4px rgba(253, 216, 53, 0.45);
}

.live-card.is-waiting .card-header {
  background: #fdd835;
  color: #000;
}

.live-card.is-waiting .card-header .order-number {
  color: #000;
}

.live-card.is-waiting .card-header .v-chip {
  background: #000 !important;
  color: #fdd835 !important;
}

.live-card.is-waiting .card-header .state-dot {
  background: #000;
}

/* Blue for finished printers waiting on the bed to be cleared */
.live-card.is-finished {
  border: 4px solid #1e88e5;
  box-shadow: 0 0 22px 4px rgba(30, 136, 229, 0.45);
}

.live-card.is-finished .card-header {
  background: #1e88e5;
  color: #fff;
}

.live-card.is-finished .card-header .order-number {
  color: #fff;
}

.live-card.is-finished .card-header .v-chip {
  background: #fff !important;
  color: #1e88e5 !important;
}

.live-card.is-finished .card-header .state-dot {
  background: #fff;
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

.media-view {
  position: absolute;
  inset: 0;
}

.media-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

/* Card sizes: shorter camera strips (cropped to fill) and tighter spacing */
.size-M .media {
  aspect-ratio: 2 / 1;
}

.size-S .media {
  aspect-ratio: 3 / 1;
}

.size-M .media-img:not(.media-thumb),
.size-S .media-img:not(.media-thumb) {
  object-fit: cover;
}

.size-S .media-thumb {
  padding: 6px;
}

.size-S .live-grid {
  gap: 8px;
}

.size-S .order-line {
  opacity: 0.9;
}
.size-S .overlay {
  padding: 4px 8px;
}

.size-S .overlay .text-body-2 {
  font-size: 0.8rem !important;
}

.size-S .thumb-badge {
  width: 40px;
  height: 40px;
}

.size-S .card-header {
  padding: 4px 8px !important;
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
}

.size-S .card-footer {
  padding: 4px 8px;
}

.slots {
  min-width: 0;
}

.temps {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  column-gap: 10px;
  text-align: right;
  margin-left: auto;
}

.size-S .slot {
  padding: 1px 6px 1px 2px;
}

.size-S .swatch {
  width: 14px;
  height: 14px;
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

.job-control {
  position: absolute;
  bottom: 8px;
  right: 8px;
  z-index: 1;
}

/* Error that paused the print: a red band across the middle of the camera, above the job details */
.has-pause-error .media-view::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  box-shadow: inset 0 0 0 4px rgb(var(--v-theme-error));
}

.pause-error {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 10px 16px;
  color: #fff;
  text-align: left;
  background: rgba(198, 40, 40, 0.9);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.5);
  animation: pause-error-flash 2s ease-in-out infinite;
}

.pause-error-icon {
  font-size: 40px;
  flex-shrink: 0;
}

.pause-error-title {
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  opacity: 0.9;
}

.pause-error-message {
  font-size: 1.35rem;
  font-weight: 800;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.size-S .pause-error {
  padding: 4px 10px;
  gap: 8px;
}

.size-S .pause-error-icon {
  font-size: 24px;
}

.size-S .pause-error-title {
  font-size: 0.65rem;
}

.size-S .pause-error-message {
  font-size: 0.95rem;
}

/* Keeps Resume clickable above the band */
.has-pause-error .job-control {
  z-index: 3;
}

@keyframes pause-error-flash {
  50% {
    background: rgba(229, 57, 53, 0.95);
  }
}

@media (prefers-reduced-motion: reduce) {
  .pause-error {
    animation: none;
  }
}

/* Narrow enough to sit beside the job overlay on short camera strips */
.size-S .job-control {
  right: 4px;
  bottom: 4px;
  padding: 0 6px;
  font-size: 0.65rem;
}

.overlay {
  position: absolute;
  top: 0;
  left: 0;
  /* Stops short of the model preview badge in the top right corner */
  max-width: calc(100% - 80px);
  min-width: min(260px, calc(100% - 80px));
  padding: 8px 12px;
  color: #fff;
  background: rgba(0, 0, 0, 0.65);
  border-radius: 0 0 8px 0;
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

.swatch-missing {
  width: 12px;
  height: 12px;
  margin-left: 4px;
  vertical-align: middle;
}

.next-prints {
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.12);
}

.next-print {
  line-height: 1.5;
  display: flex;
  align-items: center;
  gap: 8px;
}

.next-print + .next-print {
  margin-top: 4px;
}

.next-print-body {
  flex: 1;
  min-width: 0;
}

.next-image {
  width: 52px;
  height: 52px;
  flex: none;
  object-fit: contain;
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.55);
}

.swap-colour {
  white-space: nowrap;
}

.unit-warning {
  margin-top: 2px;
  padding: 1px 6px;
  border-radius: 6px;
  white-space: normal;
  line-height: 1.3;
}
.unit-warning.level-error {
  background: rgba(var(--v-theme-error), 0.85);
  color: #fff;
  font-weight: 600;
}
.unit-warning.level-warning {
  background: rgba(var(--v-theme-warning), 0.85);
  color: #000;
}
.unit-warning.level-info {
  background: rgba(0, 0, 0, 0.35);
}
.unit-warning a {
  color: inherit;
  text-decoration: underline;
}
.order-unit-link {
  color: inherit;
  font-weight: 700;
  text-decoration: underline;
}

.next-print-actions {
  display: inline-flex;
  gap: 6px;
  margin-left: 8px;
  vertical-align: middle;
}

.issue-hint {
  font-weight: 700;
}

/* Time-left pill: warms up as a print nears the finish (last 3h → 1h → 15m) */
.time-left {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 8px;
  border-radius: 999px;
  color: #fff;
  font-weight: 700;
  background-size: 200% 100%;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
}

.time-left .v-icon {
  color: inherit;
}

.time-left-soon {
  background-image: linear-gradient(90deg, #2563eb, #7c3aed, #2563eb);
}

.time-left-close {
  background-image: linear-gradient(90deg, #7c3aed, #db2777, #7c3aed);
  animation: time-left-shift 6s linear infinite;
}

.time-left-final {
  background-image: linear-gradient(90deg, #f59e0b, #ef4444, #f59e0b);
  animation: time-left-shift 3s linear infinite, time-left-glow 1.6s ease-in-out infinite;
}

@keyframes time-left-shift {
  from { background-position: 0% 0; }
  to { background-position: 200% 0; }
}

@keyframes time-left-glow {
  0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.55); }
  50% { box-shadow: 0 0 0 4px rgba(239, 68, 68, 0); }
}

@media (prefers-reduced-motion: reduce) {
  .time-left-close,
  .time-left-final {
    animation: none;
  }
}

/* Phones */
@media (max-width: 599.98px) {
  .live-toolbar {
    padding: 8px 8px 6px !important;
  }

  .farm-status,
  .size-S .farm-status {
    margin: 0 8px 12px !important;
    padding: 12px 14px;
    gap: 12px;
    align-items: flex-start;
  }

  .farm-status-label {
    font-size: 0.7rem;
  }

  .farm-status-title,
  .size-S .farm-status-title {
    font-size: 1.2rem;
  }

  .farm-status-sub {
    font-size: 0.9rem;
  }

  .issue-pill {
    width: 100%;
    font-size: 0.85rem;
    padding: 6px 10px;
    border-radius: 12px;
    justify-content: space-between;
  }

  .issue-pill .next-image {
    width: 44px;
    height: 44px;
  }

  .live-grid {
    padding: 0 8px 12px !important;
    gap: 12px;
  }

  /* The picture keeps its strip shape; the job details drop below it so they don't cover the camera */
  .media {
    aspect-ratio: auto !important;
  }

  .media-view {
    position: relative;
    aspect-ratio: 16 / 9;
  }

  .size-M .media-view {
    aspect-ratio: 2 / 1;
  }

  .size-S .media-view {
    aspect-ratio: 3 / 1;
  }

  .overlay {
    position: static;
    max-width: none;
    min-width: 0;
    border-radius: 0;
    background: rgba(0, 0, 0, 0.85);
  }

  .overlay .text-truncate {
    white-space: normal;
  }

  .thumb-badge {
    width: 48px;
    height: 48px;
  }

  .media-thumb {
    padding: 12px;
  }

  .card-footer {
    flex-wrap: wrap;
  }

  .next-image {
    width: 44px;
    height: 44px;
  }

  .next-print {
    align-items: flex-start;
  }

  .next-print-actions {
    display: flex;
    margin: 4px 0 0;
  }
}
</style>
