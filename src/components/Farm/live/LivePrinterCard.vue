<template>
  <article
    class="lv-card"
    :class="[
      `tone-${style.tone}`,
      `density-${density}`,
      `layout-${layout}`,
      {
        'is-wall': wall,
        'farm-summary': summary && !expandedCard,
        'farm-preview': mobilePreview && !expandedCard,
        'is-classic': classic,
        'has-model': thumbnail && cameraSrc && !cameraFailed && printer.fileName && density !== 'compact',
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
          <h3
            class="lv-name"
            :title="typeName ? `${printer.name} · ${typeName}` : printer.name"
          >{{ printer.name }}</h3>
          <span
            v-if="typeName && density !== 'compact'"
            class="lv-type"
          >{{ typeName }}</span>
        </div>
        <a
          v-if="!mediaLabels && printer.order && orderUrl"
          :href="orderUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="lv-order"
          :title="orderTitle"
        >#{{ printer.order.orderNumber }}</a>
        <span
          v-else-if="!mediaLabels && printer.order"
          class="lv-order"
          :title="orderTitle"
        >#{{ printer.order.orderNumber }}</span>
        <LiveStatusBadge
          :label="style.label"
          :tone="style.tone"
          :icon="style.icon"
          :title="style.label"
        />
        <button v-if="summary || mobilePreview" type="button" class="farm-expand"
          :class="{ 'mobile-only': !summary }" :aria-expanded="expandedCard"
          :aria-label="`Details for ${printer.name}`" @click="expandedCard = !expandedCard">
          <v-icon>{{ expandedCard ? 'expand_less' : 'expand_more' }}</v-icon>
        </button>
        <v-btn
          v-if="!wall"
          class="lv-logs-btn"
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
              prepend-icon="history"
              title="Printer event log"
              @click="emit('view-logs')"
            />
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

      <div v-if="summary && !expandedCard && status === 'idle'" class="farm-summary-line">
        {{ nextUnit ? nextUnit.ref : 'No job assigned' }}
      </div>
      <!-- Camera or model preview with status overlays -->
      <div
        v-if="!actionView && !(summary && !expandedCard)"
        class="lv-media"
        :class="{ 'has-todo': todo }"
      >
        <div v-if="mediaLabels && (printer.order || completion)" class="lv-corners">
          <component
            :is="orderUrl ? 'a' : 'span'"
            v-if="printer.order"
            class="lv-order"
            :href="orderUrl ?? undefined"
            :target="orderUrl ? '_blank' : undefined"
            rel="noopener noreferrer"
            :title="orderTitle"
          >#{{ printer.order.orderNumber }}</component>
          <span v-if="completion" class="lv-eta">ETA {{ completion.label }}</span>
        </div>
        <img
          v-if="cameraSrc && !cameraFailed"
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

        <!-- Finished: a see-through reminder over the camera, so what printed stays in view -->
        <div
          v-if="clearStrip"
          class="lv-clear-strip"
        >
          <v-icon
            size="18"
            aria-hidden="true"
          >cleaning_services</v-icon>
          <span class="lv-clear-strip-text">Clear the bed</span>
          <v-btn
            v-if="!readonly"
            size="small"
            variant="flat"
            class="lv-clear-strip-btn"
            prepend-icon="check"
            :loading="clearingBed"
            title="The plate is empty: stop asking and let the next print start"
            @click="emit('bed-cleared')"
          >Bed cleared</v-btn>
        </div>

        <LiveNextOverlay
          v-if="classic && todo && standardCard"
          v-bind="todo"
          class="lv-todo-oncam"
          :can-download="!readonly && todo.canDownload"
          :downloading="downloading"
          @download="emit('download')"
          :plan="todo.plan"
          :filaments="printer.filaments"
          :can-unload="canUnload"
          :unloading="unloading"
          @unload="(e: number[]) => emit('unload', e)"
          :can-clear-bed="canClearBed"
          :clearing-bed="clearingBed"
          @bed-cleared="emit('bed-cleared')"
        />
      </div>

      <LiveNextOverlay
        v-if="todo && (!summary || expandedCard)"
        v-bind="todo"
        inline
        class="lv-todo-under"
        :action-view="actionView && layout === 'grid'"
        :can-download="!readonly && todo.canDownload"
        :downloading="downloading"
        @download="emit('download')"
        :plan="todo.plan"
        :filaments="printer.filaments"
        :can-unload="canUnload"
        :unloading="unloading"
        @unload="(e: number[]) => emit('unload', e)"
        :can-clear-bed="canClearBed && !clearStrip"
        :clearing-bed="clearingBed"
        @bed-cleared="emit('bed-cleared')"
      />

      <!-- Print info -->
      <section class="lv-info">
        <span v-if="mobilePreview && completion && !expandedCard" class="farm-eta">ETA {{ completion.label }}</span>
        <div
          v-if="printer.order && (density !== 'compact' || (!classic && hasJob))"
          class="lv-customer"
          :title="orderTitle"
        >
          <span
            v-if="printer.order.part"
            class="lv-part"
          ><v-icon size="13" aria-hidden="true">inventory_2</v-icon>{{ printer.order.part === 'base' ? 'Base' : 'Figurine' }}</span>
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
            v-if="shipBy"
            class="lv-shipby"
            :class="shipBy.tone ? `tone-${shipBy.tone}` : null"
            :title="shipBy.title"
          ><v-icon size="13" aria-hidden="true">local_shipping</v-icon><span class="lv-word">Ship&nbsp;</span>{{ shipBy.text }}</span>
        </div>

        <div
          v-if="printer.fileName"
          class="lv-file"
        >
          <img
            v-if="thumbnail && cameraSrc && !cameraFailed && density !== 'compact'"
            :src="thumbnail"
            alt="Model preview"
            class="lv-file-thumb is-zoomable"
            role="button"
            tabindex="0"
            title="Click to enlarge"
            @click="openImage(thumbnail, previewTitle)"
            @keydown.enter="openImage(thumbnail, previewTitle)"
          />
          <!-- The base engraving names the figurine far better than the file does: the file is in the tooltip -->
          <span
            class="lv-file-name"
            :class="{ 'is-named': shortRef }"
            :title="shortRef ? `${shortRef}\n${printer.fileName}` : printer.fileName"
          >{{ shortRef ?? cleanFileName(printer.fileName) }}</span>
        </div>

        <!-- Running or paused job: percentage and time left lead -->
        <template v-if="hasJob && (classic || (status !== 'heating' && !initializing))">
          <div class="lv-headline">
            <div class="lv-figures">
              <span class="lv-pct">{{ printer.progress !== null ? `${Math.floor(printer.progress)}%` : '–' }}</span>
              <span
                v-if="printer.remainingSeconds !== null"
                class="lv-left"
                :class="{ 'is-soon': finishingSoon }"
              >{{ duration(printer.remainingSeconds) }}<span class="lv-left-unit"> left</span></span>
            </div>
            <div
              v-if="completion && !mediaLabels"
              class="lv-completion"
              title="Expected completion"
            ><v-icon size="15" aria-hidden="true">flag</v-icon><span class="lv-word">Done ~</span><strong>{{ completion.day }} {{ completion.time }}</strong></div>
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
        </template>
        <div
          v-else-if="!todo"
          class="lv-idle"
        >{{ !classic && initializing ? 'Initializing' : !classic && status === 'heating' ? 'Heating' : idleText }}</div>

        <!-- Layer, elapsed time and temperatures share one row; the narrowest cards fold it away -->
        <div
          v-if="showMeta || showTemps"
          class="lv-stats"
          :class="{ 'is-open': detailsOpen }"
        >
          <div
            v-if="showMeta"
            class="lv-meta"
          >
            <span
              v-if="printer.layer !== null && printer.totalLayers"
              :title="`Layer ${printer.layer} of ${printer.totalLayers}`"
            ><v-icon size="13" aria-hidden="true">layers</v-icon>{{ printer.layer }}/{{ printer.totalLayers }}</span>
            <span
              v-if="printer.elapsedSeconds != null"
              title="Time elapsed"
            ><v-icon size="13" aria-hidden="true">timer</v-icon>{{ duration(printer.elapsedSeconds) }}<span class="lv-word">&nbsp;elapsed</span></span>
            <span
              v-if="printer.stateText && printer.state !== 'paused'"
              class="lv-state-text"
            >{{ printer.stateText }}</span>
          </div>
          <div
            v-if="showTemps"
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
      </section>

      <!-- Loaded filament, always in one row where it fits -->
      <div class="lv-strip">
        <LiveFilamentSlots
          class="lv-filaments"
          :slots="shownSlots(printer)"
          :single-colour="printer.singleColour"
          :no-spool-in-nozzle="noSpoolInNozzle(printer)"
          :detailed="density === 'detailed'"
        />
        <button
          v-if="showMeta || showTemps"
          type="button"
          class="lv-details-toggle"
          :aria-expanded="detailsOpen"
          :aria-label="`${detailsOpen ? 'Hide' : 'Show'} layer and temperature details for ${printer.name}`"
          title="Layer, elapsed time and temperatures"
          @click="detailsOpen = !detailsOpen"
        ><v-icon size="18" aria-hidden="true">{{ detailsOpen ? 'expand_less' : 'expand_more' }}</v-icon></button>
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
      :now="now"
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
      :now="now"
      :filaments="printer.filaments"
      :can-unload="canUnload"
      :unloading="unloading"
      @download="emit('download')"
      @unload="(e: number[]) => emit('unload', e)"
    />

    <!-- Controls: Pause and Stop only while there is a job to pause or stop -->
    <footer
      v-if="!wall"
      class="lv-controls"
    >
      <v-btn
        v-if="!readonly && hasJob"
        size="small"
        variant="tonal"
        :prepend-icon="printer.state === 'paused' ? 'play_arrow' : 'pause'"
        :disabled="!canPauseResume"
        :loading="busy"
        :aria-label="`${printer.state === 'paused' ? 'Resume' : 'Pause'} ${printer.name}`"
        @click="emit('toggle-pause')"
      >{{ printer.state === 'paused' ? 'Resume' : 'Pause' }}</v-btn>
      <v-btn
        v-if="!readonly && hasJob"
        size="small"
        variant="text"
        prepend-icon="stop"
        :disabled="!canPauseResume"
        class="lv-stop"
        :aria-label="`Stop the print on ${printer.name}`"
        @click="emit('stop')"
      >Stop</v-btn>
      <v-btn
        v-if="canClearFailed"
        size="small"
        variant="tonal"
        prepend-icon="check"
        :loading="clearingBed"
        title="The fault is dealt with and the plate is empty: this printer can take the next print"
        @click="emit('bed-cleared')"
      >Bed cleared</v-btn>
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
        class="lv-focus-btn"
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
import LiveNextOverlay from './LiveNextOverlay.vue'
import { isBambuType, isMoonrakerType } from '@/shared/printer-types.constants'
import LiveSentList from './LiveSentList.vue'
import {
  cleanFileName,
  lastPrintText,
  nightText,
  clockTime,
  eta,
  displayStatus,
  duration,
  isHeating,
  needsBedCleared,
  noSpoolInNozzle,
  pauseError,
  printingName,
  readinessOf,
  hasSwapPlan,
  shipByText,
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
  /** Units waiting at Ready to Print (Up next), for the turnaround text when this printer has no suggestion */
  waitingCount?: number
  alerts: LiveAlert[]
  density: LiveDensity
  layout?: 'grid' | 'focus'
  summary?: boolean
  wall?: boolean
  classic?: boolean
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
  /** Toolheads are being unloaded for the next print's swap */
  unloading?: boolean
  /** Marking the bed clear is under way */
  clearingBed?: boolean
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
  /** Unload these toolheads so the next print's spools can be swapped */
  unload: [extruders: number[]]
  /** Someone emptied the plate of a finished printer */
  'bed-cleared': []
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

const shortRef = computed(() => printingName(props.printer.order))
const previewTitle = computed(() =>
  props.printer.fileName ? (shortRef.value ?? cleanFileName(props.printer.fileName)) : `${props.printer.name} model preview`
)

const layout = computed(() => props.layout ?? 'grid')
const expandedCard = ref(false)
const standardCard = computed(() => props.density === 'standard' && layout.value === 'grid' && !props.wall)
const completion = computed(() => {
  const { remainingSeconds, state } = props.printer
  if (!hasJob.value || remainingSeconds === null || state !== 'printing') return null
  const done = props.now + remainingSeconds * 1000
  return {
    day: new Date(done).toLocaleDateString([], { weekday: 'short' }),
    label: eta(props.now, remainingSeconds),
    time: clockTime(done)
  }
})
const shipBy = computed(() => shipByText(props.printer.order?.shipBy, props.now))
const status = computed(() => displayStatus(props.printer))
/** Only opens anything on the narrowest cards; wider ones always show the stats */
const detailsOpen = ref(false)
const initializing = computed(
  () => props.printer.layer === 0 && (status.value === 'printing' || status.value === 'heating')
)
/** What this printer takes next: a unit sent to it from the slicer goes first, else its suggestion */
const nextUnit = computed(() => sent.value[0] ?? props.suggestion ?? null)
const turnaround = computed(() =>
  turnaroundPriority(status.value, props.hasWaitingWork, nextUnit.value, props.waitingCount ?? 0)
)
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
// Alerts, pauses and recovery actions must remain visible even on small screens.
const mobilePreview = computed(() => !props.wall && !props.classic && layout.value === 'grid'
  && props.density === 'standard' && status.value === 'printing' && !initializing.value && !worst.value)
const temps = computed(() => splitTemperatures(props.printer))

/** The line under the header: workflow and operational issues (hardware faults use the band instead) */
const flags = computed(() =>
  // Offline / manual pause already show in the status badge; faults show in the band. A stalled print shows nowhere else
  props.alerts.filter((a) => a.kind === 'workflow' || a.id.endsWith(':stalled') || (a.kind === 'info' && a.title !== 'Finished'))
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
const showMeta = computed(() => hasJob.value && (props.density !== 'compact' || !!props.wall))
/** A cold, finished or idle printer's temperatures tell nothing; a hot or faulted one still shows them */
const showTemps = computed(() => {
  const { online, temperatures } = props.printer
  if (!online || !temperatures.length) return false
  return (
    hasJob.value ||
    props.density === 'detailed' ||
    status.value === 'error' ||
    (!props.classic && status.value === 'heating') ||
    temperatures.some((t) => (t.target ?? 0) > 0)
  )
})
const hasCamera = computed(() => !!props.cameraSrc && !props.cameraFailed)
const finishingSoon = computed(
  () => props.printer.state === 'printing' && props.printer.remainingSeconds !== null && props.printer.remainingSeconds <= 15 * 60
)

const camera = computed<{ state: 'live' | 'down' | 'none'; label: string; title: string }>(() => {
  if (!props.printer.online) return { state: 'down', label: 'Offline', title: 'Printer offline: no camera feed' }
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
      return lastPrintText(p, props.now) ?? (p.error || 'Not connected')
    case 'complete':
      return 'Finished · clear the bed for the next print'
    case 'cancelled':
      return 'Print cancelled · clear the bed for the next print'
    case 'error':
      return p.stateText || p.error || 'Printer error'
    case 'unknown':
      return 'Status unknown'
    default:
      return 'Available for a job'
  }
})

/**
 * A finished or idle printer says what to do over its camera: the next print's picture and base engraving. It
 * takes the place of the text under the camera and of the Print next row.
 */
const todo = computed(() => {
  const finished = needsBedCleared(status.value)
  if (!finished && status.value !== 'idle') return null
  const sentUnit = sent.value[0]
  const s = sentUnit ? null : props.suggestion
  const unit = sentUnit ?? s
  const tone = style.value.tone
  const compact = props.density === 'compact' || !!props.wall
  if (!unit) {
    // Nothing matched to this printer: only the instruction, and none for an idle one with no work waiting
    const action = turnaround.value?.action ?? (finished ? 'Clear the bed' : null)
    return action ? { action, tone, badges: [], swatches: [], shipBy: null, canDownload: false, plan: null } : null
  }
  const verb = unit.needsSlicing ? 'slice and send this' : 'print this'
  const product = unit.shortName || unit.itemName || ''
  const name = unit.engraving || product || unit.ref
  // The swap plan needs room: not in compact and wall views
  const plan = compact ? null : s
  const planShown = !!plan && hasSwapPlan(plan)
  return {
    action: finished ? `Clear the bed ${unit.needsSlicing ? 'then' : 'and'} ${verb}` : verb[0].toUpperCase() + verb.slice(1),
    tone,
    name,
    detail: [`#${unit.orderNumber} ${shortUnit(unit.ref)}`, name === product ? '' : product].filter(Boolean).join(' · '),
    fullTitle: [unit.customerName, unit.ref, unit.itemName].filter(Boolean).join(' · '),
    image: sentUnit ? sentImages.value[sentUnit.ref] || undefined : props.suggestionImage,
    unitRef: s?.ref,
    checks: s?.checks ?? [],
    badges: s ? readinessOf(s, planShown).filter((b) => b.key !== 'ready') : [],
    // The swap plan names each colour to load
    swatches: planShown ? [] : s?.missing ?? [],
    shipBy: shipByText(unit.shipBy, props.now),
    night: nightText(s, props.now),
    // Compact and wall views have no buttons, as on the Print next row
    operationsUrl: compact ? null : unit.operationsUrl,
    // A sent unit's file is saved from the sent list under the card
    canDownload: !!s && !compact,
    plan
  }
})

/** Finished or cancelled, and the bed not yet marked clear */
const needsClearing = computed(() => needsBedCleared(status.value))
const canClearBed = computed(() => needsClearing.value && !props.readonly)
/** A Bambu printer keeps reporting a failed print until its next one: clearing the bed is what frees it */
const canClearFailed = computed(
  () => status.value === 'error' && isBambuType(props.printer.printerType) && !props.readonly
)
/**
 * A finished printer with a camera keeps the camera in view, so the print on the bed can be seen, with a
 * see-through reminder across it. The classic view's next-print overlay already carries the reminder.
 */
const clearStrip = computed(
  () => needsClearing.value && hasCamera.value && !band.value && !(props.classic && standardCard.value)
)
const actionView = computed(
  () => !props.classic && !props.wall && !!todo.value && !band.value && !clearStrip.value
)
const mediaLabels = computed(() => !props.classic && !props.wall && !actionView.value)

/** Unloading for a swap: a Klipper printer (Snapmaker U1) that is not printing, for someone who may control it */
const canUnload = computed(
  () =>
    !props.readonly &&
    !props.wall &&
    isMoonrakerType(props.printer.printerType) &&
    props.printer.online &&
    ['idle', 'complete', 'cancelled'].includes(props.printer.state)
)

const NEXT_STATES = ['printing', 'paused', 'complete', 'idle', 'cancelled']
const showNext = computed(
  () =>
    (!props.summary || expandedCard.value) &&
    props.nextPrintsAvailable &&
    // A unit already sent here from the slicer is what prints next
    !sent.value.length &&
    // Already over the camera
    !(todo.value && props.suggestion) &&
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
  border-radius: 8px;
  overflow: hidden;
  scroll-margin: 80px;
}

/* Grid cards lay themselves out from their own width, whatever the screen or column count */
.lv-card.layout-grid {
  container: lvcard / inline-size;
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
  gap: 6px;
  padding: 7px 4px 5px 10px;
  min-height: 38px;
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

/* The type gives way first, so it can never run into the name or the status */
.lv-type {
  flex: 0 100 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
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
  /* The next-print overlay sizes itself from the picture's width, which the wide one-per-row card keeps small */
  container: lvmedia / inline-size;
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

.lv-todo-oncam {
  display: none !important;
}

/* Above the camera chip and enlarge button, and see-through so the finished print shows */
.lv-clear-strip {
  position: absolute;
  left: 50%;
  bottom: 36px;
  transform: translateX(-50%);
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: calc(100% - 16px);
  padding: 4px 4px 4px 10px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--lv-tone, #fb8c00) 80%, transparent);
  background: rgba(11, 13, 16, 0.5);
  color: #fff;
  font-size: 0.85rem;
  font-weight: 700;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
  white-space: nowrap;
}

.lv-clear-strip-text {
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-clear-strip-btn {
  background: #2e7d32 !important;
  color: #fff !important;
  border-radius: 999px !important;
  text-shadow: none;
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
  padding: 6px 10px 2px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.lv-customer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 6px;
  font-size: 0.78rem;
  color: var(--lv-text-2);
}

.lv-customer-name {
  order: -1;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--lv-text);
}

.lv-part,
.lv-shipby {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 0 6px;
  border: 1px solid color-mix(in srgb, currentColor 55%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, currentColor 12%, transparent);
  font-size: 0.7rem;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;
}

.lv-part {
  color: var(--lv-violet, #a5a2ff);
}

/* Sits at the far end of the order line when there is room, else wraps under it */
.lv-shipby {
  margin-left: auto;
  color: var(--lv-text-2);
}

/* Due within two days (amber) or overdue (red); the card's own tone must not leak in, so only the pill's class counts */
.lv-shipby.tone-amber,
.lv-shipby.tone-red {
  color: var(--lv-tone);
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

.lv-file {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.lv-file-thumb {
  width: 22px;
  height: 22px;
  object-fit: contain;
  border-radius: 4px;
  background: var(--lv-surface-2);
  flex: none;
}

.lv-file-name {
  min-width: 0;
  font-size: 0.75rem;
  color: var(--lv-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-file-name.is-named {
  font-size: 0.9rem;
  font-weight: 650;
  color: var(--lv-text);
}

.lv-headline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 2px 8px;
  font-variant-numeric: tabular-nums;
}

.lv-figures {
  display: flex;
  align-items: baseline;
  gap: 8px;
  white-space: nowrap;
}

.lv-pct {
  font-size: 1.7rem;
  font-weight: 800;
  line-height: 1.1;
}

.lv-left {
  font-size: 1.35rem;
  font-weight: 700;
  line-height: 1.1;
}

.lv-left.is-soon {
  color: var(--lv-green);
}

.lv-left-unit {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--lv-text-2);
}

.lv-completion {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 0.78rem;
  color: var(--lv-text-2);
  white-space: nowrap;
}

.lv-completion strong {
  color: var(--lv-text);
  font-size: 0.85rem;
}

.lv-bar {
  height: 6px;
  border-radius: 999px;
  background: var(--lv-surface-3);
  overflow: hidden;
  margin: 1px 0;
}

.lv-bar > span {
  display: block;
  height: 100%;
  background: var(--lv-tone);
  border-radius: inherit;
  transition: width 0.6s ease;
}

.lv-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1px 10px;
  font-size: 0.73rem;
  color: var(--lv-text-2);
  font-variant-numeric: tabular-nums;
}

.lv-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 1px 8px;
}

.lv-meta > span {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  white-space: nowrap;
}

.lv-meta .v-icon {
  opacity: 0.7;
}

.lv-idle {
  font-size: 0.82rem;
  color: var(--lv-text-2);
}

/* Filament */
.lv-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 3px 10px 4px;
}

.lv-details-toggle {
  display: none;
  flex: none;
  margin-left: auto;
  padding: 0 2px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--lv-text-2);
  cursor: pointer;
}

.lv-details-toggle:focus-visible {
  outline: 2px solid var(--lv-blue);
}

.lv-temps {
  display: flex;
  flex-wrap: wrap;
  gap: 1px 8px;
  margin-left: auto;
}

.lv-temps-main {
  display: inline-flex;
  gap: 8px;
  white-space: nowrap;
}

.lv-temps-main .v-icon {
  margin-right: 1px;
  opacity: 0.7;
}

.lv-target {
  color: var(--lv-text-3);
}

.is-heating {
  color: var(--lv-blue);
}

/* Controls */
.layout-grid .lv-controls {
  margin-top: auto;
}

.lv-controls {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px 5px;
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

.density-compact .lv-pct {
  font-size: 1.35rem;
}

.density-compact .lv-left {
  font-size: 1.05rem;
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

.is-wall .lv-completion strong {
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
  padding: 8px 16px;
}

.layout-focus .lv-stats {
  justify-content: flex-start;
  font-size: 0.85rem;
}

.layout-focus .lv-temps {
  margin-left: 0;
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

.lv-card.is-classic {
  border-radius: 10px;
}

.is-classic.is-standard {
  border-radius: 12px;
  border-color: var(--lv-border-strong);
}

.is-standard:not(.has-critical):not(.has-warning)::before {
  display: none;
}

/* The camera runs edge to edge: every pixel of card width goes to the picture */
.is-standard .lv-media {
  border-block: 1px solid var(--lv-border);
  background: var(--lv-surface-2);
}

.is-standard .lv-media-thumb {
  padding: 5%;
  opacity: 1;
}

.is-standard .lv-name {
  font-size: 1.1rem;
  font-weight: 750;
}

.is-standard .lv-pct,
.is-standard .lv-left {
  font-size: clamp(1.45rem, 8cqi, 2.4rem);
  font-weight: 800;
}

.is-standard .lv-left {
  border-inline-start: 1px solid var(--lv-border-strong);
  padding-inline-start: 8px;
}

.is-standard .lv-left-unit {
  font-size: max(0.7rem, 0.42em);
  font-weight: 650;
}

/* Compact: under 360px */
@container lvcard (max-width: 359.98px) {
  .lv-head {
    gap: 5px;
    padding: 5px 2px 4px 8px;
    min-height: 34px;
  }

  /* A long name takes a second line instead of shrinking to a few letters */
  .lv-head .lv-name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    white-space: normal;
    overflow-wrap: anywhere;
    font-size: 0.92rem;
    line-height: 1.15;
  }

  .lv-type,
  .lv-logs-btn,
  .lv-focus-btn,
  .lv-state-text,
  .lv-part .v-icon,
  .lv-meta .lv-word,
  .lv-shipby .lv-word {
    display: none;
  }

  .lv-flag {
    margin: 0 6px 5px;
    padding: 2px 6px;
  }

  .lv-info {
    padding: 5px 8px 1px;
    gap: 2px;
  }

  .lv-customer {
    gap: 2px 5px;
    font-size: 0.73rem;
  }

  .lv-customer .lv-customer-name {
    font-size: 0.98rem;
  }

  .lv-strip {
    padding: 2px 8px 3px;
  }

  .lv-controls {
    gap: 2px;
    padding: 1px 4px 4px;
  }

  .lv-controls .v-btn {
    padding-inline: 8px;
    min-width: 0;
  }

  .lv-band {
    padding: 5px 8px;
    gap: 6px;
  }

  .lv-band-icon {
    font-size: 22px;
  }

  .lv-band-message {
    font-size: 0.9rem;
  }
}

/* Ultra-compact: under 280px, down to the 240px minimum */
@container lvcard (max-width: 279.98px) {
  .lv-head {
    gap: 4px;
    padding-left: 6px;
  }

  /* Status shows as its icon and colour; the word stays for screen readers and the tooltip */
  .lv-head :deep(.lv-badge) {
    padding: 0 4px;
  }

  .lv-head :deep(.lv-badge > span:last-child) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .lv-info {
    padding-inline: 6px;
  }

  .lv-completion .lv-word,
  .lv-file-thumb {
    display: none;
  }

  .is-standard .lv-left {
    padding-inline-start: 6px;
  }

  .lv-strip {
    padding-inline: 6px;
    gap: 2px;
  }

  .lv-details-toggle {
    display: inline-flex;
  }

  .lv-stats:not(.is-open) {
    display: none;
  }

  .lv-controls {
    padding-inline: 2px;
  }

  .lv-controls .v-btn {
    padding-inline: 5px;
  }

  .lv-controls :deep(.v-btn__prepend) {
    margin-inline: 0 3px;
  }

  .lv-controls :deep(.v-btn__append) {
    margin-inline: 3px 0;
  }
}

/* One wide card per row: picture left, the details beside it */
@container lvcard (min-width: 740px) {
  .is-classic.is-standard .lv-card-body {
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

  .is-classic.is-standard .lv-todo-oncam {
    display: flex !important;
  }

  .is-classic.is-standard .lv-todo-under {
    display: none !important;
  }

  /* The overlay takes the bottom of the picture: the camera chip and enlarge button move up */
  .is-classic.is-standard .lv-media.has-todo .lv-cam-chip,
  .is-classic.is-standard .lv-media.has-todo .lv-enlarge {
    top: 8px;
    bottom: auto;
  }

  /* A wider picture when it carries the next print, so the overlay leaves the bed in view */
  .is-classic.is-standard .lv-card-body:has(.lv-media.has-todo) {
    grid-template-columns: minmax(280px, 30%) auto minmax(0, 1fr) minmax(170px, 21%);
  }

  .is-classic.is-standard .lv-info,
  .is-classic.is-standard .lv-strip,
  .is-classic.is-standard .lv-headline,
  .is-classic.is-standard .lv-stats {
    display: contents;
  }

  .is-classic.is-standard .lv-media {
    grid-area: media;
    align-self: stretch;
    aspect-ratio: auto;
    border: 1px solid var(--lv-border-strong);
    border-radius: 14px;
    overflow: hidden;
  }

  .is-classic.is-standard .lv-head { grid-area: head; padding: 0; min-height: 30px; }
  .is-classic.is-standard .lv-flag { grid-area: flag; margin: 0; }
  .is-classic.is-standard .lv-customer { grid-area: order; }
  .is-classic.is-standard .lv-figures,
  .is-classic.is-standard .lv-idle { grid-area: figures; }
  .is-classic.is-standard .lv-bar { grid-area: bar; height: 12px; }
  .is-classic.is-standard .lv-filaments { grid-area: filaments; }
  .is-classic.is-standard .lv-file { grid-area: file; }
  .is-classic.is-standard .lv-completion { grid-area: completion; }
  .is-classic.is-standard .lv-meta { grid-area: meta; }
  .is-classic.is-standard .lv-temps { grid-area: temps; }

  .is-classic.is-standard .lv-shipby {
    margin-left: 0;
  }

  .is-classic.is-standard .lv-pct,
  .is-classic.is-standard .lv-left {
    font-size: clamp(1.25rem, 6cqi, 4.5rem);
  }

  .is-classic.is-standard .lv-left {
    padding-inline-start: clamp(8px, 2cqi, 24px);
  }

  .is-classic.is-standard .lv-completion strong {
    font-size: clamp(1.2rem, 2.2cqi, 1.8rem);
  }

  .is-classic.is-standard :is(.lv-completion, .lv-meta, .lv-temps) {
    align-self: stretch;
    border-inline-start: 1px solid var(--lv-border-strong);
    padding: 6px 0 6px 12px;
    margin: 0;
    font-size: 0.85rem;
    color: var(--lv-text-2);
  }

  .is-classic.is-standard .lv-meta {
    display: grid;
    align-content: center;
    gap: 6px;
  }

  .is-classic.is-standard .lv-temps {
    align-items: center;
  }

  .is-classic.is-standard .lv-temps-main {
    flex-wrap: wrap;
    gap: 4px 10px;
  }
}

.lv-corners {
  position: absolute;
  inset: 8px 8px auto;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  pointer-events: none;
}

.lv-corners > * {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 4px 8px;
  border-radius: 6px;
  background: rgb(9 14 22 / 84%);
  color: white;
  font-size: clamp(0.8rem, 4cqi, 1.1rem);
  font-weight: 700;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}

.lv-corners a.lv-order {
  pointer-events: auto;
  color: white;
}

.lv-eta {
  margin-left: auto;
}

.lv-card:not(.is-classic, .is-wall) .lv-todo-under {
  margin: 0 10px 6px;
  min-height: 108px;
}

/* Keep both corner labels legible before splitting the card. */
@container lvcard (min-width: 600px) {
  .layout-grid:not(.is-wall, .is-classic):has(.lv-media) .lv-card-body {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
    grid-template-areas:
      "head head"
      "flag flag"
      "media info"
      "media strip"
      "next next";
    grid-template-rows: auto auto 1fr auto auto;
    padding: 0 9px;
    column-gap: 9px;
    padding-bottom: 5px;
  }

  .layout-grid:not(.is-wall, .is-classic):has(.lv-media) .lv-head { grid-area: head; padding-inline: 0; }
  .layout-grid:not(.is-wall, .is-classic):has(.lv-media) .lv-flag { grid-area: flag; margin-inline: 0; }
  .layout-grid:not(.is-wall, .is-classic):has(.lv-media) .lv-info { grid-area: info; padding: 4px 0; min-width: 0; }
  .layout-grid:not(.is-wall, .is-classic):has(.lv-media) .lv-strip { grid-area: strip; padding: 2px 0; }
  .layout-grid:not(.is-wall, .is-classic):has(.lv-media) .lv-todo-under { grid-area: next; margin-top: 6px; }

  .layout-grid:not(.is-wall, .is-classic):has(.lv-media) .lv-media {
    grid-area: media;
    aspect-ratio: auto;
    min-height: 165px;
    border: 1px solid var(--lv-border);
    border-radius: 6px;
    overflow: hidden;
  }

  .layout-grid:not(.is-wall, .is-classic):has(.lv-media) .lv-figures {
    flex-wrap: wrap;
    column-gap: 6px;
  }

  .layout-grid:not(.is-wall, .is-classic):has(.lv-media) .lv-word {
    display: none;
  }
}

@container lvcard (min-width: 760px) {
  .layout-grid.has-model:not(.is-wall, .is-classic) .lv-info {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(56px, 32%);
    align-content: center;
    column-gap: 8px;
  }

  .layout-grid.has-model:not(.is-wall, .is-classic) .lv-info > :not(.lv-file) {
    grid-column: 1;
  }

  .layout-grid.has-model:not(.is-wall, .is-classic) .lv-file {
    grid-column: 2;
    grid-row: 1 / span 6;
    align-self: center;
    flex-direction: column;
    align-items: stretch;
    text-align: right;
  }

  .layout-grid.has-model:not(.is-wall, .is-classic) .lv-file-thumb {
    width: 100%;
    height: auto;
    aspect-ratio: 1;
  }
}

.lv-card:not(.is-classic) .lv-figures .lv-left {
  order: -1;
  border: 0;
  padding: 0;
  font-size: clamp(1.2rem, 7cqi, 2rem);
  font-weight: 800;
}

.lv-card:not(.is-classic) .lv-figures .lv-pct {
  font-size: clamp(1rem, 5cqi, 1.5rem);
  color: var(--lv-tone);
}

.lv-card:not(.is-classic) .lv-bar {
  height: 6px;
}

.is-wall:not(.show-wall-camera, .is-classic) .lv-media {
  display: contents;
}

.is-wall:not(.show-wall-camera, .is-classic) .lv-media > :not(.lv-band, .lv-initializing) {
  display: none;
}

.is-wall:not(.show-wall-camera, .is-classic) :is(.lv-band, .lv-initializing) {
  position: static;
  transform: none;
  margin: 0 8px;
}

.is-wall:not(.is-classic) .lv-enlarge,
.is-wall:not(.is-classic) :is(.lv-strip, .lv-stats, .lv-file, .lv-completion) {
  display: none;
}

.is-wall:not(.is-classic) .lv-figures .lv-left {
  font-size: clamp(2rem, 10cqi, 4rem);
}

.is-wall:not(.is-classic) .lv-figures .lv-pct {
  font-size: clamp(1.5rem, 6cqi, 2.5rem);
}

@media (prefers-reduced-motion: reduce) {
  .lv-bar > span {
    transition: none;
  }
}

.lv-card:not(.is-classic) { border-radius: 13px; }
.farm-expand { min-width: 40px; min-height: 44px; }
.mobile-only, .farm-eta { display: none; }
.farm-summary-line {
  padding: 0 12px 5px;
  color: var(--lv-text-2);
  font-size: .88rem;
  overflow-wrap: anywhere;
}
.farm-summary :is(.lv-info, .lv-controls, .lv-details-toggle),
.farm-summary:not(:has(.farm-summary-line)) .lv-strip { display: none; }
.farm-summary .lv-strip { padding-bottom: 10px; }
.farm-summary .lv-type { display: none; }

@media (min-width: 700px) and (max-width: 1379px) {
  .lv-card.is-standard.farm-preview.layout-grid .lv-card-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-areas: "head head" "flag flag" "media info" "media strip";
    padding: 0 8px 8px;
    column-gap: 8px;
  }
  .farm-preview .lv-head { grid-area: head; }
  .farm-preview .lv-flag { grid-area: flag; }
  .farm-preview .lv-media { grid-area: media; min-height: 145px; aspect-ratio: auto; border-radius: 8px; }
  .farm-preview .lv-info { grid-area: info; min-width: 0; padding: 5px 0; }
  .farm-preview .lv-strip { grid-area: strip; min-width: 0; padding: 4px 0; }
  .farm-preview .lv-figures { flex-wrap: wrap; }
}
.farm-summary .lv-card-body { display: block; }
@media (max-width: 699px) {
  .mobile-only { display: block; }
  .farm-preview .lv-type { display: none; }
  .lv-card.farm-preview.layout-grid .lv-card-body {
    display: grid;
    grid-template-columns: 38% minmax(0, 1fr);
    grid-template-areas: "head head" "flag flag" "media info";
    padding: 0 8px 8px;
  }
  .farm-preview .lv-head { grid-area: head; padding-inline: 0; }
  .farm-preview .lv-flag { grid-area: flag; }
  .lv-card.farm-preview.layout-grid .lv-media { grid-area: media; aspect-ratio: auto; min-height: 88px; border-radius: 8px; }
  .farm-preview .lv-info { grid-area: info; padding: 4px 8px; min-width: 0; }
  .farm-preview .farm-eta { display: block; font-size: .85rem; color: var(--lv-text-2); }
  .farm-preview .lv-figures { flex-wrap: wrap; }
  .farm-preview :is(.lv-corners, .lv-strip, .lv-stats, .lv-controls, .lv-file, .lv-customer, .lv-logs-btn) {
    display: none;
  }
}
</style>
