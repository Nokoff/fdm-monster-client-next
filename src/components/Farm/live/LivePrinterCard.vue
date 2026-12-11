<template>
  <article
    class="lv-card"
    :class="[
      `tone-${style.tone}`,
      `density-${density}`,
      `layout-${layout}`,
      {
        'is-wall': wall,
        'is-standard': standardCard,
        'has-critical': worst === 'critical',
        'has-warning': worst === 'warning',
        'needs-turnaround': turnaround,
        'is-drop-ready': canDrop && dragging,
        'is-drop-over': canDrop && dropOver
      }
    ]"
    :aria-label="`${printer.name}: ${style.label}`"
    @dragenter="onDragOver"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <div
      v-if="canDrop && dragging"
      class="lv-drop-hint"
      aria-hidden="true"
    >
      <span>{{ dropOver ? `Sent to ${printer.name}` : 'Drop here' }}</span>
    </div>
    <div class="lv-card-body">
      <header class="lv-head">
        <span
          class="lv-conn"
          :class="printer.online ? 'is-online' : 'is-offline'"
          :title="printer.online ? 'Connected' : 'Not connected'"
          role="img"
          :aria-label="printer.online ? 'Connected' : 'Not connected'"
        />
        <div class="lv-head-name">
          <h3 class="lv-name">{{ printer.name }}</h3>
          <span
            v-if="typeName && density !== 'compact'"
            class="lv-type"
          >{{ typeName }}</span>
        </div>
        <a
          v-if="printer.order && orderUrl"
          :href="orderUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="lv-order"
          :title="orderTitle"
        >#{{ printer.order.orderNumber }}</a>
        <span
          v-else-if="printer.order"
          class="lv-order"
          :title="orderTitle"
        >#{{ printer.order.orderNumber }}</span>
        <LiveStatusBadge
          :label="style.label"
          :tone="style.tone"
          :icon="style.icon"
        />
        <v-btn
          v-if="!wall"
          icon="history"
          size="x-small"
          variant="text"
          :aria-label="`View ${printer.name} event log`"
          title="View printer event log"
          @click="emit('view-logs')"
        />
        <v-menu
          v-if="!wall"
          location="bottom end"
        >
          <template #activator="{ props: menu }">
            <v-btn
              v-bind="menu"
              icon="more_vert"
              size="x-small"
              variant="text"
              :aria-label="`More for ${printer.name}`"
            />
          </template>
          <v-list density="compact">
            <v-list-item
              v-if="layout !== 'focus'"
              prepend-icon="center_focus_strong"
              title="Focus on this printer"
              @click="emit('focus')"
            />
            <v-list-item
              prepend-icon="open_in_full"
              title="Enlarge camera"
              :disabled="!hasCamera"
              @click="emit('enlarge')"
            />
            <v-list-item
              prepend-icon="refresh"
              title="Reconnect camera"
              :disabled="!printer.camera"
              @click="emit('retry-camera')"
            />
            <v-list-item
              v-if="!readonly"
              prepend-icon="folder_open"
              title="Printer files and controls"
              :disabled="!canViewPrinter"
              @click="emit('view-printer')"
            />
            <v-list-item
              prepend-icon="open_in_new"
              title="Open order on the website"
              :disabled="!orderUrl"
              :href="orderUrl ?? undefined"
              target="_blank"
              rel="noopener noreferrer"
            />
          </v-list>
        </v-menu>
      </header>

      <!-- Workflow / operational warning: one line, amber or blue, never over the camera -->
      <div
        v-if="headline"
        class="lv-flag"
        :class="`sev-${headline.severity}`"
        :title="headline.detail ?? headline.title"
      >
        <v-icon
          size="15"
          aria-hidden="true"
        >{{ headline.severity === 'info' ? 'info' : 'warning' }}</v-icon>
        <span class="lv-flag-text">
          <template v-if="headline.unit">{{ headline.unit }}: </template>{{ headline.title }}
        </span>
        <span
          v-if="moreFlags"
          class="lv-flag-more"
        >+{{ moreFlags }}</span>
      </div>

      <!-- Camera or model preview with status overlays -->
      <div class="lv-media">
        <img
          v-if="cameraSrc && !cameraFailed && !(standardCard && thumbnail)"
          :src="cameraSrc"
          :alt="`${printer.name} camera`"
          class="lv-media-img"
          loading="lazy"
          decoding="async"
          @error="emit('camera-error')"
        />
        <img
          v-else-if="thumbnail"
          :src="thumbnail"
          alt="Model preview"
          class="lv-media-img lv-media-thumb is-zoomable"
          role="button"
          tabindex="0"
          title="Click to enlarge"
          @click="openImage(thumbnail, previewTitle)"
          @keydown.enter="openImage(thumbnail, previewTitle)"
        />
        <div
          v-else
          class="lv-media-empty"
        >
          <v-icon
            size="36"
            aria-hidden="true"
          >{{ !printer.online ? 'cloud_off' : 'videocam_off' }}</v-icon>
          <span>{{ !printer.online ? 'Printer offline' : cameraFailed ? 'Camera not responding' : 'No camera' }}</span>
        </div>

        <span
          class="lv-cam-chip"
          :class="`cam-${camera.state}`"
          :title="camera.title"
        >
          <span class="lv-cam-dot" />{{ camera.label }}
        </span>
        <v-btn
          v-if="hasCamera"
          class="lv-enlarge"
          icon="open_in_full"
          size="x-small"
          variant="flat"
          :aria-label="`Enlarge ${printer.name} camera`"
          title="Enlarge camera"
          @click="emit('enlarge')"
        />
        <v-btn
          v-else-if="cameraFailed"
          class="lv-enlarge"
          size="x-small"
          variant="flat"
          prepend-icon="refresh"
          @click="emit('retry-camera')"
        >Retry</v-btn>

        <!-- The printer stopped itself: say why, right across the camera -->
        <div
          v-if="band"
          class="lv-band"
          :class="{ 'is-amber': printer.printerState !== 'error' && printer.state !== 'error' }"
          role="alert"
        >
          <v-icon
            class="lv-band-icon"
            aria-hidden="true"
          >error</v-icon>
          <div class="lv-band-text">
            <div class="lv-band-title">{{ band.title }}</div>
            <div class="lv-band-message">{{ band.message }}</div>
          </div>
        </div>
        <div
          v-else-if="initializing"
          class="lv-initializing"
        >Initializing</div>
      </div>

      <!-- Print info -->
      <section class="lv-info">
        <div
          v-if="printer.order && density !== 'compact'"
          class="lv-customer"
          :title="orderTitle"
        >
          <span
            v-if="printer.order.part"
            class="lv-part"
          ><v-icon v-if="standardCard" size="18" aria-hidden="true">inventory_2</v-icon> {{ printer.order.part === 'base' ? 'Base' : 'Figurine' }}</span>
          <span class="lv-customer-name">{{ printer.order.customerName }}</span>
          <template
            v-for="u in printer.order.units"
            :key="u.ref"
          >
            <a
              v-if="u.operationsUrl"
              :href="u.operationsUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="lv-unit"
              title="Open this unit on the website (needs a website sign-in)"
            >{{ shortUnit(u.ref) }}</a>
            <span
              v-else
              class="lv-unit"
            >{{ shortUnit(u.ref) }}</span>
          </template>
          <span
            v-if="printer.order.shipBy"
            class="lv-shipby"
          ><v-icon v-if="standardCard" size="18" aria-hidden="true">calendar_month</v-icon> {{ standardCard ? `Ship ${shipDate}` : `Ship by ${printer.order.shipBy}` }}</span>
        </div>

        <div
          v-if="printer.fileName"
          class="lv-file"
        >
          <img
            v-if="thumbnail && cameraSrc && !cameraFailed && density !== 'compact' && !standardCard"
            :src="thumbnail"
            alt=""
            class="lv-file-thumb is-zoomable"
            role="button"
            tabindex="0"
            title="Click to enlarge"
            @click="openImage(thumbnail, previewTitle)"
            @keydown.enter="openImage(thumbnail, previewTitle)"
          />
          <span
            class="lv-file-name"
            :title="printer.fileName"
          >{{ cleanFileName(printer.fileName) }}</span>
        </div>

        <!-- Running or paused job: percentage and time left lead -->
        <template v-if="hasJob">
          <div class="lv-figures">
            <span class="lv-pct">{{ printer.progress !== null ? `${Math.floor(printer.progress)}%` : '–' }}</span>
            <span
              v-if="printer.remainingSeconds !== null"
              class="lv-left"
              :class="{ 'is-soon': finishingSoon }"
            >{{ duration(printer.remainingSeconds) }}<span class="lv-left-unit"> left</span></span>
            <span
              v-if="!standardCard && printer.remainingSeconds !== null && printer.state === 'printing'"
              class="lv-eta"
              title="Expected completion"
            >Done ~{{ eta(now, printer.remainingSeconds) }}</span>
          </div>
          <div v-if="standardCard && completion" class="lv-completion">
            <span><v-icon size="20" aria-hidden="true">flag</v-icon> Done ~{{ completion.day }}</span>
            <strong>{{ completion.time }}</strong>
          </div>
          <div
            class="lv-bar"
            role="progressbar"
            :aria-valuenow="Math.floor(printer.progress ?? 0)"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-label="`${printer.name} progress`"
          >
            <span :style="{ width: `${Math.min(100, Math.max(0, printer.progress ?? 0))}%` }" />
          </div>
          <div
            v-if="density !== 'compact' || wall"
            class="lv-meta"
          >
            <span v-if="printer.layer !== null && printer.totalLayers"><v-icon v-if="standardCard" size="19" aria-hidden="true">layers</v-icon> {{ standardCard ? `L${printer.layer} / ${printer.totalLayers}` : `Layer ${printer.layer}/${printer.totalLayers}` }}</span>
            <span v-if="standardCard ? printer.elapsedSeconds != null : printer.elapsedSeconds"><v-icon v-if="standardCard" size="19" aria-hidden="true">timer</v-icon> {{ duration(printer.elapsedSeconds ?? 0) }} elapsed</span>
            <span v-if="printer.stateText && printer.state !== 'paused'">{{ printer.stateText }}</span>
          </div>
        </template>
        <div
          v-else
          class="lv-idle"
        >{{ idleText }}</div>
      </section>

      <!-- Filament (left) + temperatures (right) -->
      <div class="lv-strip">
        <LiveFilamentSlots
          class="lv-filaments"
          :slots="shownSlots(printer)"
          :single-colour="printer.singleColour"
          :detailed="density === 'detailed'"
        />
        <div
          v-if="printer.online && printer.temperatures.length"
          class="lv-temps"
        >
          <template v-if="density === 'detailed'">
            <span
              v-for="t in printer.temperatures"
              :key="t.name"
              :class="{ 'is-heating': isHeating(t) }"
            >{{ tempText(t) }}</span>
          </template>
          <v-tooltip
            v-else
            location="top"
            :disabled="!temps.rest.length"
          >
            <template #activator="{ props: tip }">
              <span
                v-bind="tip"
                class="lv-temps-main"
                :tabindex="temps.rest.length ? 0 : -1"
              >
                <span
                  v-if="temps.nozzle"
                  :class="{ 'is-heating': isHeating(temps.nozzle) }"
                  :title="`${temps.nozzle.name} temperature`"
                ><v-icon
                  size="13"
                  aria-hidden="true"
                >thermostat</v-icon>{{ temps.nozzle.current ?? '–' }}°<span
                  v-if="temps.nozzle.target"
                  class="lv-target"
                >/{{ temps.nozzle.target }}°</span></span>
                <span
                  v-if="temps.bed"
                  :class="{ 'is-heating': isHeating(temps.bed) }"
                  title="Bed temperature"
                ><v-icon
                  size="13"
                  aria-hidden="true"
                >texture</v-icon>{{ temps.bed.current ?? '–' }}°<span
                  v-if="temps.bed.target"
                  class="lv-target"
                >/{{ temps.bed.target }}°</span></span>
              </span>
            </template>
            <div
              v-for="t in printer.temperatures"
              :key="t.name"
            >{{ tempText(t) }}</div>
          </v-tooltip>
        </div>
      </div>
    </div>

    <LiveSentList
      v-if="sent.length"
      :entries="sent"
      :images="sentImages"
      :compact="density === 'compact' || wall"
      :draggable="!wall && !readonly"
      :readonly="readonly"
      :busy="sentBusy"
      @unsend="(ref: string) => emit('unsend', ref)"
      @drag-start="(ref: string) => emit('unit-drag-start', ref)"
      @drag-end="emit('unit-drag-end')"
    />

    <LiveNextPrint
      v-if="showNext"
      :suggestion="suggestion"
      :image="suggestionImage"
      :label="nextLabel"
      :compact="density === 'compact' || wall"
      :downloading="downloading"
      :can-download="!readonly"
      @download="emit('download')"
    />

    <!-- Controls: always the same place, disabled when they don't apply -->
    <footer
      v-if="!wall"
      class="lv-controls"
    >
      <v-btn
        v-if="!readonly"
        size="small"
        variant="tonal"
        :prepend-icon="printer.state === 'paused' ? 'play_arrow' : 'pause'"
        :disabled="!canPauseResume"
        :loading="busy"
        :aria-label="`${printer.state === 'paused' ? 'Resume' : 'Pause'} ${printer.name}`"
        @click="emit('toggle-pause')"
      >{{ printer.state === 'paused' ? 'Resume' : 'Pause' }}</v-btn>
      <v-btn
        v-if="!readonly"
        size="small"
        variant="text"
        prepend-icon="stop"
        :disabled="!canPauseResume"
        class="lv-stop"
        :aria-label="`Stop the print on ${printer.name}`"
        @click="emit('stop')"
      >Stop</v-btn>
      <v-spacer />
      <v-btn
        size="small"
        variant="text"
        append-icon="open_in_new"
        :href="orderUrl ?? undefined"
        :disabled="!orderUrl"
        target="_blank"
        rel="noopener noreferrer"
        title="Open the order on the website (needs a website sign-in)"
      >Order</v-btn>
      <v-btn
        v-if="layout !== 'focus' && density !== 'compact'"
        size="small"
        variant="text"
        icon="center_focus_strong"
        :aria-label="`Focus on ${printer.name}`"
        title="Focus on this printer"
        @click="emit('focus')"
      />
    </footer>
  </article>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { LivePrinter } from '@/backend/farm.service'
import type { NextPrintSuggestion } from '@/backend/heartfelt.service'
import { getPrinterTypeName } from '@/shared/printer-types.constants'
import LiveStatusBadge from './LiveStatusBadge.vue'
import LiveFilamentSlots from './LiveFilamentSlots.vue'
import LiveNextPrint from './LiveNextPrint.vue'
import LiveSentList from './LiveSentList.vue'
import {
  cleanFileName,
  clockTime,
  displayStatus,
  duration,
  eta,
  isHeating,
  pauseError,
  shortUnit,
  shownSlots,
  isUnitDrag,
  splitTemperatures,
  STATUS_STYLES,
  turnaroundPriority,
  UNIT_DRAG_TYPE,
  tempText,
  worstSeverity,
  type LiveAlert,
  type ReadyQueueEntry
} from './live-model'
import type { LiveDensity } from './live-prefs'
import { useLiveImage } from './live-image'

const openImage = useLiveImage()

const props = defineProps<{
  printer: LivePrinter
  hasWaitingWork: boolean
  alerts: LiveAlert[]
  density: LiveDensity
  layout?: 'grid' | 'focus'
  wall?: boolean
  now: number
  cameraSrc: string
  cameraFailed: boolean
  thumbnail?: string
  /** Whether next-print suggestions are available at all (website integration answered) */
  nextPrintsAvailable: boolean
  suggestion: NextPrintSuggestion | null
  suggestionImage?: string
  busy: boolean
  downloading: boolean
  canViewPrinter: boolean
  /** Ready to Print units the operator sent to this printer from the slicer */
  sent?: ReadyQueueEntry[]
  sentImages?: Record<string, string>
  /** Ref of a sent unit being saved */
  sentBusy?: string | null
  /** A Ready to Print unit is being dragged somewhere on the page */
  dragging?: boolean
  /** View only (a guest): no print controls, no marking units sent */
  readonly?: boolean
}>()

const emit = defineEmits<{
  'camera-error': []
  'retry-camera': []
  'toggle-pause': []
  stop: []
  focus: []
  enlarge: []
  'view-printer': []
  'view-logs': []
  download: []
  /** A Ready to Print unit was dropped on this card: it was sent to this printer */
  'drop-unit': [ref: string]
  unsend: [ref: string]
  'unit-drag-start': [ref: string]
  'unit-drag-end': []
}>()

const sent = computed(() => props.sent ?? [])
const sentImages = computed(() => props.sentImages ?? {})

// ---- Drop target for Ready to Print units ----
const dropOver = ref(false)
const canDrop = computed(() => !props.wall && !props.readonly)

function onDragOver(e: DragEvent) {
  if (!canDrop.value || !isUnitDrag(e)) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  dropOver.value = true
}

function onDragLeave(e: DragEvent) {
  const to = e.relatedTarget as Node | null
  if (!to || !(e.currentTarget as HTMLElement).contains(to)) dropOver.value = false
}

function onDrop(e: DragEvent) {
  dropOver.value = false
  if (!canDrop.value || !isUnitDrag(e)) return
  e.preventDefault()
  const unitRef = e.dataTransfer?.getData(UNIT_DRAG_TYPE)
  if (unitRef) emit('drop-unit', unitRef)
}

watch(
  () => props.dragging,
  (d) => {
    if (!d) dropOver.value = false
  }
)

const previewTitle = computed(() => (props.printer.fileName ? cleanFileName(props.printer.fileName) : `${props.printer.name} model preview`))

const layout = computed(() => props.layout ?? 'grid')
const standardCard = computed(() => props.density === 'standard' && layout.value === 'grid' && !props.wall)
const completion = computed(() => {
  const { remainingSeconds, state } = props.printer
  if (remainingSeconds === null || state !== 'printing') return null
  const done = props.now + remainingSeconds * 1000
  return {
    day: new Date(done).toLocaleDateString([], { weekday: 'short' }),
    time: clockTime(done)
  }
})
const shipDate = computed(() => {
  const value = props.printer.order?.shipBy
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
})
const status = computed(() => displayStatus(props.printer))
const initializing = computed(
  () => props.printer.layer === 0 && (status.value === 'printing' || status.value === 'heating')
)
const turnaround = computed(() => turnaroundPriority(status.value, props.hasWaitingWork))
const style = computed(() => {
  const base = STATUS_STYLES[status.value]
  return { ...base, tone: turnaround.value?.tone ?? base.tone }
})
const typeName = computed(() => {
  const n = getPrinterTypeName(props.printer.printerType)
  return n && n !== 'Unknown' ? n : null
})
const band = computed(() => pauseError(props.printer))
const worst = computed(() => worstSeverity(props.alerts))
const temps = computed(() => splitTemperatures(props.printer))

/** The line under the header: workflow and operational issues (hardware faults use the band instead) */
const flags = computed(() =>
  // Offline / manual pause already show in the status badge; faults show in the band
  props.alerts.filter((a) => a.kind === 'workflow' || (a.kind === 'info' && a.title !== 'Finished'))
)
const headline = computed(() => flags.value[0] ?? null)
const moreFlags = computed(() => Math.max(0, flags.value.length - 1))

const orderUrl = computed(() => props.printer.order?.units.find((u) => u.operationsUrl)?.operationsUrl ?? null)

const orderTitle = computed(() => {
  const o = props.printer.order
  if (!o) return ''
  const units = o.units.map((u) => [u.ref, u.itemName, ...Object.values(u.personalisation ?? {})].filter(Boolean).join(' '))
  const how = o.matchedBy === 'ref' ? 'unit reference' : o.matchedBy === 'label' ? 'production label' : 'order number only'
  return [`Order ${o.orderNumber} for ${o.customerName} (matched by ${how})`, ...units].join('\n')
})

const hasJob = computed(() => props.printer.online && (props.printer.state === 'printing' || props.printer.state === 'paused'))
const canPauseResume = computed(() => hasJob.value && props.printer.enabled)
const hasCamera = computed(() => !!props.cameraSrc && !props.cameraFailed)
const finishingSoon = computed(
  () => props.printer.state === 'printing' && props.printer.remainingSeconds !== null && props.printer.remainingSeconds <= 15 * 60
)

const camera = computed<{ state: 'live' | 'preview' | 'down' | 'none'; label: string; title: string }>(() => {
  if (!props.printer.online) return { state: 'down', label: 'Offline', title: 'Printer offline: no camera feed' }
  if (standardCard.value && props.thumbnail && !props.cameraFailed) {
    return { state: 'preview', label: 'Preview', title: 'Model preview' }
  }
  if (props.cameraSrc && !props.cameraFailed) return { state: 'live', label: 'Camera', title: 'Camera feed connected' }
  if (props.cameraFailed) return { state: 'down', label: 'Camera lost', title: 'The camera feed stopped responding' }
  if (props.printer.camera) return { state: 'none', label: 'Connecting', title: 'Waiting for the camera feed' }
  if (props.thumbnail) return { state: 'none', label: 'Preview', title: 'No camera: showing the model preview' }
  return { state: 'none', label: 'No camera', title: 'No camera set up for this printer' }
})

const idleText = computed(() => {
  if (turnaround.value) return turnaround.value.action
  const p = props.printer
  switch (status.value) {
    case 'disabled':
      return 'Disabled'
    case 'offline':
      return p.error || 'Not connected'
    case 'complete':
      return 'Finished · clear the bed for the next print'
    case 'cancelled':
      return 'Print cancelled · available'
    case 'error':
      return p.stateText || p.error || 'Printer error'
    case 'unknown':
      return 'Status unknown'
    default:
      return 'Available for a job'
  }
})

const NEXT_STATES = ['printing', 'paused', 'complete', 'idle', 'cancelled']
const showNext = computed(
  () =>
    props.nextPrintsAvailable &&
    // A unit already sent here from the slicer is what prints next
    !sent.value.length &&
    props.printer.enabled &&
    props.printer.online &&
    NEXT_STATES.includes(props.printer.state) &&
    // Compact and wall views skip the empty "nothing matched" line
    (!!props.suggestion || (props.density !== 'compact' && !props.wall))
)
const nextLabel = computed(() => (hasJob.value ? 'Up next' : 'Print next'))
</script>

<style scoped>
.lv-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--lv-surface);
  border: 1px solid var(--lv-border);
  border-radius: 10px;
  overflow: hidden;
  scroll-margin: 80px;
}

/* Thin status accent along the top edge */
.lv-card::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: 3px;
  background: var(--lv-tone);
  z-index: 1;
}

.lv-card.has-critical {
  border-color: color-mix(in srgb, var(--lv-red) 65%, transparent);
}

.lv-card.has-warning {
  border-color: color-mix(in srgb, var(--lv-amber) 40%, transparent);
}

.lv-card.needs-turnaround:not(.has-critical) {
  border-color: color-mix(in srgb, var(--lv-tone) 65%, transparent);
}

.lv-card.needs-turnaround::before {
  height: 5px;
}

.lv-card.needs-turnaround .lv-idle {
  color: var(--lv-tone);
  font-weight: 700;
}

/* While a Ready to Print unit is dragged: every card is a drop target; the camera and controls don't catch it */
.lv-card.is-drop-ready {
  outline: 2px dashed color-mix(in srgb, var(--lv-blue) 55%, transparent);
  outline-offset: -2px;
}

.lv-card.is-drop-ready > * {
  pointer-events: none;
}

.lv-card.is-drop-over {
  outline: 3px solid var(--lv-blue);
}

.lv-drop-hint {
  position: absolute;
  inset: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--lv-blue) 10%, transparent);
  pointer-events: none;
}

.lv-drop-hint span {
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--lv-surface);
  border: 1px solid var(--lv-blue);
  color: var(--lv-blue);
  font-size: 0.85rem;
  font-weight: 600;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
}

.lv-card.is-drop-over .lv-drop-hint {
  background: color-mix(in srgb, var(--lv-blue) 22%, transparent);
}

.lv-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 6px 7px 12px;
  min-height: 44px;
}

.lv-conn {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: none;
}

.lv-conn.is-online {
  background: var(--lv-green);
}

.lv-conn.is-offline {
  background: transparent;
  border: 1.5px solid var(--lv-text-3);
}

.lv-head-name {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.lv-name {
  font-size: 0.95rem;
  font-weight: 600;
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-type {
  font-size: 0.7rem;
  color: var(--lv-text-3);
  white-space: nowrap;
}

.lv-order {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--lv-text-2);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-decoration: none;
}

a.lv-order:hover {
  color: var(--lv-text);
  text-decoration: underline;
}

.lv-flag {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 10px 8px;
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 0.78rem;
  color: var(--sev);
  background: color-mix(in srgb, var(--sev) 10%, transparent);
}

.lv-flag.sev-warning,
.lv-flag.sev-critical {
  --sev: var(--lv-amber);
}

.lv-flag.sev-info {
  --sev: var(--lv-blue);
}

.lv-flag-text {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 500;
}

.lv-flag-more {
  font-weight: 600;
  opacity: 0.85;
}

/* Camera */
.lv-media {
  position: relative;
  aspect-ratio: 16 / 9;
  background: #0b0d10;
}

.lv-media-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.lv-media-thumb {
  padding: 16%;
  opacity: 0.9;
}

.is-zoomable {
  cursor: zoom-in;
}

.lv-media-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: rgba(255, 255, 255, 0.4);
  font-size: 0.78rem;
}

.lv-cam-chip {
  position: absolute;
  left: 8px;
  bottom: 8px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 7px;
  border-radius: 5px;
  font-size: 0.68rem;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.85);
  background: rgba(0, 0, 0, 0.55);
  z-index: 3;
}

.lv-cam-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.45);
}

.cam-live .lv-cam-dot {
  background: var(--lv-green);
}

.cam-down .lv-cam-dot {
  background: var(--lv-red);
}

.lv-enlarge {
  position: absolute;
  right: 8px;
  bottom: 8px;
  z-index: 3;
  background: rgba(0, 0, 0, 0.55) !important;
  color: rgba(255, 255, 255, 0.9) !important;
}

.lv-initializing {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 2;
  padding: 5px 12px;
  border-radius: 6px;
  background: rgba(11, 13, 16, 0.88);
  color: #fff;
  font-size: 0.85rem;
  font-weight: 600;
  pointer-events: none;
}

/* Error that paused the print: a red band across the middle of the camera */
.lv-band {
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
  background: rgba(190, 30, 30, 0.92);
}

.lv-band.is-amber {
  color: #1a1300;
  background: rgba(210, 153, 34, 0.94);
}

.lv-media:has(.lv-band.is-amber)::after {
  box-shadow: inset 0 0 0 3px var(--lv-amber) !important;
}

.lv-media:has(.lv-band)::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  box-shadow: inset 0 0 0 3px var(--lv-red);
}

.lv-band-icon {
  font-size: 34px;
  flex-shrink: 0;
}

.lv-band-text {
  min-width: 0;
}

.lv-band-title {
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  opacity: 0.9;
}

.lv-band-message {
  font-size: 1.2rem;
  font-weight: 700;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

/* Print info */
.lv-info {
  padding: 10px 12px 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.lv-customer {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 8px;
  font-size: 0.8rem;
  color: var(--lv-text-2);
}

.lv-part {
  font-weight: 600;
  color: var(--lv-text);
}

.lv-customer-name {
  color: var(--lv-text);
}

.lv-unit {
  color: var(--lv-text-2);
  font-variant-numeric: tabular-nums;
}

a.lv-unit {
  text-decoration: underline;
  text-decoration-color: var(--lv-border-strong);
  text-underline-offset: 2px;
}

.lv-shipby {
  white-space: nowrap;
}

.lv-file {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.lv-file-thumb {
  width: 28px;
  height: 28px;
  object-fit: contain;
  border-radius: 4px;
  background: var(--lv-surface-2);
  flex: none;
}

.lv-file-name {
  font-size: 0.8rem;
  color: var(--lv-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-figures {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-top: 2px;
  font-variant-numeric: tabular-nums;
}

.lv-pct {
  font-size: 1.7rem;
  font-weight: 700;
  line-height: 1;
}

.lv-left {
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1;
}

.lv-left.is-soon {
  color: var(--lv-green);
}

.lv-left-unit {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--lv-text-2);
}

.lv-eta {
  margin-left: auto;
  font-size: 0.78rem;
  color: var(--lv-text-2);
  white-space: nowrap;
}

.lv-bar {
  height: 5px;
  border-radius: 3px;
  background: var(--lv-surface-3);
  overflow: hidden;
  margin: 4px 0 2px;
}

.lv-bar > span {
  display: block;
  height: 100%;
  background: var(--lv-tone);
  border-radius: 3px;
  transition: width 0.6s ease;
}

.lv-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  font-size: 0.75rem;
  color: var(--lv-text-2);
  font-variant-numeric: tabular-nums;
}

.lv-idle {
  font-size: 0.85rem;
  color: var(--lv-text-2);
  padding: 4px 0 2px;
}

/* Filament + temps */
.lv-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 12px 8px;
}

.lv-temps {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 2px 10px;
  font-size: 0.75rem;
  color: var(--lv-text-2);
  font-variant-numeric: tabular-nums;
  margin-left: auto;
  text-align: right;
}

.lv-temps-main {
  display: inline-flex;
  gap: 10px;
  white-space: nowrap;
}

.lv-temps-main .v-icon {
  margin-right: 2px;
  opacity: 0.7;
}

.lv-target {
  color: var(--lv-text-3);
}

.is-heating {
  color: var(--lv-blue);
}

/* Controls */
.lv-controls {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 8px;
  margin-top: auto;
  border-top: 1px solid var(--lv-border);
}

.lv-stop:not(:disabled) {
  color: var(--lv-red);
}

/* Density: compact */
.density-compact .lv-head {
  min-height: 38px;
  padding-top: 7px;
  padding-bottom: 5px;
}

.density-compact .lv-info {
  padding: 6px 10px 4px;
}

.density-compact .lv-pct {
  font-size: 1.35rem;
}

.density-compact .lv-left {
  font-size: 1.05rem;
}

.density-compact .lv-strip {
  padding: 4px 10px 6px;
}

.density-compact .lv-band {
  padding: 6px 10px;
  gap: 8px;
}

.density-compact .lv-band-icon {
  font-size: 24px;
}

.density-compact .lv-band-message {
  font-size: 0.95rem;
}

.density-compact .lv-controls :deep(.v-btn__content) {
  font-size: 0.72rem;
}

/* Density: detailed */
.density-detailed .lv-pct {
  font-size: 2rem;
}

/* Wall screen: readable from across the room */
.is-wall .lv-name {
  font-size: 1.15rem;
}

.is-wall .lv-pct {
  font-size: 2.4rem;
}

.is-wall .lv-left {
  font-size: 1.8rem;
}

.is-wall .lv-eta {
  font-size: 0.95rem;
}

.is-wall .lv-bar {
  height: 8px;
}

.is-wall .lv-idle {
  font-size: 1.05rem;
}

/* Focus: camera left, details right */
.layout-focus {
  display: grid;
  grid-template-columns: minmax(0, 2.2fr) minmax(320px, 1fr);
  grid-template-rows: auto auto auto auto auto auto 1fr;
  grid-template-areas:
    'head head'
    'flag flag'
    'media info'
    'media strip'
    'media next'
    'media controls'
    'media .';
}

.layout-focus .lv-head {
  grid-area: head;
}

.layout-focus .lv-flag {
  grid-area: flag;
}

.layout-focus .lv-media {
  grid-area: media;
  align-self: start;
}

.layout-focus .lv-info {
  grid-area: info;
  padding: 16px;
}

.layout-focus .lv-strip {
  grid-area: strip;
  flex-direction: column;
  align-items: flex-start;
  padding: 8px 16px;
}

.layout-focus .lv-temps {
  margin-left: 0;
  justify-content: flex-start;
}

.layout-focus :deep(.lv-next) {
  grid-area: next;
}

.layout-focus .lv-controls {
  grid-area: controls;
  margin-top: 0;
  border-bottom: 1px solid var(--lv-border);
}

.layout-focus .lv-pct {
  font-size: 3rem;
}

.layout-focus .lv-left {
  font-size: 2rem;
}

@media (max-width: 959.98px) {
  .layout-focus {
    display: flex;
  }
}

@media (max-width: 599.98px) {
  .lv-band {
    padding: 6px 10px;
    gap: 8px;
  }

  .lv-band-icon {
    font-size: 26px;
  }

  .lv-band-message {
    font-size: 1rem;
  }
}

.lv-card-body {
  display: contents;
}

.is-standard {
  container-type: inline-size;
  border-radius: 20px;
  border-color: var(--lv-border-strong);
}

.is-standard:not(.has-critical):not(.has-warning)::before {
  display: none;
}

.is-standard .lv-media {
  margin: 0 12px;
  border: 1px solid var(--lv-border-strong);
  border-radius: 14px;
  overflow: hidden;
  background: var(--lv-surface-2);
}

.is-standard .lv-media-thumb {
  padding: 5%;
  opacity: 1;
}

.is-standard .lv-name,
.is-standard .lv-customer-name {
  font-size: 1.25rem;
  font-weight: 750;
}

.is-standard .lv-customer {
  align-items: center;
  gap: 8px;
}

.is-standard .lv-customer-name {
  order: -1;
  overflow-wrap: anywhere;
}

.is-standard .lv-part,
.is-standard .lv-shipby {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border: 1px solid currentColor;
  border-radius: 999px;
}

.is-standard .lv-part {
  color: var(--lv-violet, #a5a2ff);
  background: color-mix(in srgb, currentColor 12%, transparent);
}

.is-standard .lv-shipby {
  color: var(--lv-amber);
  background: color-mix(in srgb, currentColor 12%, transparent);
}

.is-standard .lv-figures {
  align-items: center;
  gap: clamp(8px, 2cqi, 24px);
}

.is-standard .lv-pct,
.is-standard .lv-left {
  font-size: clamp(1.25rem, 6cqi, 4.5rem);
  font-weight: 800;
  white-space: nowrap;
}

.is-standard .lv-left {
  border-inline-start: 1px solid var(--lv-border-strong);
  padding-inline-start: clamp(8px, 2cqi, 24px);
}

.is-standard .lv-left-unit {
  font-size: 0.42em;
  font-weight: 650;
}

.is-standard .lv-bar {
  height: 12px;
  border-radius: 999px;
}

.is-standard .lv-bar > span {
  border-radius: inherit;
}

.lv-completion {
  display: grid;
  gap: 3px;
  color: var(--lv-text-2);
  font-size: 0.9rem;
}

.lv-completion strong {
  color: var(--lv-text);
  font-size: clamp(1.2rem, 3cqi, 2.25rem);
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}

@container (min-width: 740px) {
  .is-standard .lv-card-body {
    display: grid;
    grid-template-columns: minmax(120px, 16%) auto minmax(0, 1fr) minmax(170px, 21%);
    grid-template-areas:
      "media head head head"
      "media flag flag flag"
      "media order order completion"
      "media figures figures meta"
      "media bar bar meta"
      "media filaments file temps";
    gap: 5px clamp(12px, 2cqi, 24px);
    align-items: center;
    padding: 14px;
    min-height: 204px;
  }

  .is-standard .lv-info,
  .is-standard .lv-strip {
    display: contents;
  }

  .is-standard .lv-media {
    grid-area: media;
    align-self: stretch;
    aspect-ratio: auto;
    margin: 0;
  }

  .is-standard .lv-head { grid-area: head; padding: 0; min-height: 30px; }
  .is-standard .lv-flag { grid-area: flag; margin: 0; }
  .is-standard .lv-customer { grid-area: order; }
  .is-standard .lv-figures,
  .is-standard .lv-idle { grid-area: figures; }
  .is-standard .lv-bar { grid-area: bar; }
  .is-standard .lv-filaments { grid-area: filaments; }
  .is-standard .lv-file { grid-area: file; }
  .is-standard .lv-completion { grid-area: completion; }
  .is-standard .lv-meta { grid-area: meta; }
  .is-standard .lv-temps { grid-area: temps; }

  .is-standard :is(.lv-completion, .lv-meta, .lv-temps) {
    align-self: stretch;
    border-inline-start: 1px solid var(--lv-border-strong);
    padding: 6px 0 6px 12px;
    margin: 0;
  }

  .is-standard .lv-meta {
    display: grid;
    align-content: center;
    gap: 6px;
    border-block-start: 1px solid var(--lv-border);
  }

  .is-standard .lv-temps {
    border-block-start: 1px solid var(--lv-border);
    justify-content: flex-start;
    align-items: center;
  }

  .is-standard .lv-temps-main {
    flex-wrap: wrap;
    gap: 4px 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .lv-bar > span {
    transition: none;
  }
}
</style>
