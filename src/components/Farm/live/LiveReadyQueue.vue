<template>
  <section
    class="lv-rq"
    :class="{ 'is-drop-ready': canUnsendHere, 'is-drop-over': canUnsendHere && dropOver }"
    aria-label="Ready to print queue"
    @dragenter="onDragOver"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <header class="lv-rq-head">
      <h2 class="lv-rq-title">Ready to print</h2>
      <span class="lv-rq-count">{{ entries.length }} figurine{{ entries.length === 1 ? '' : 's' }} waiting</span>
      <v-spacer />
      <span
        v-if="!noControls"
        class="lv-rq-hint"
      >Express first, then ship-by date. Sent one from the slicer? Drag its row onto that printer.</span>
      <span
        v-if="canUnsendHere"
        class="lv-rq-drop-hint"
      >Drop here to put it back</span>
    </header>

    <div
      v-if="!entries.length"
      class="lv-rq-empty"
    >Nothing at Ready to Print on the website right now.</div>

    <div
      v-if="entries.length"
      class="lv-rq-row lv-rq-colhead"
      aria-hidden="true"
    >
      <span
        v-if="!noControls"
        class="lv-rq-grip is-blank"
      />
      <span class="lv-rq-pos">#</span>
      <span class="lv-rq-img is-head" />
      <div class="lv-rq-body">
        <span>Item</span>
        <span>Priority</span>
        <span>Goes to</span>
        <span>Colours</span>
      </div>
      <span
        v-if="!noControls"
        class="lv-rq-actions"
      />
    </div>

    <ol
      v-if="entries.length"
      class="lv-rq-list"
    >
      <li
        v-for="(e, i) in shown"
        :key="e.ref"
        class="lv-rq-row"
        :class="{
          'is-draggable': canDrag(e),
          'is-dragging': draggingRef === e.ref,
          'is-print-fix': e.printFix
        }"
        :draggable="canDrag(e) ? 'true' : undefined"
        :title="
          e.printFix
            ? 'Sent back to the artist for a print fix. It can be printed once the fixed file is back at Ready to Print.'
            : !noControls
              ? 'Drag onto the printer you sent it to from the slicer'
              : undefined
        "
        @dragstart="onDragStart($event, e)"
        @dragend="emit('drag-end')"
      >
        <v-icon
          v-if="canDrag(e)"
          class="lv-rq-grip"
          icon="drag_indicator"
          size="16"
          aria-hidden="true"
        />
        <span
          v-else-if="!noControls"
          class="lv-rq-grip is-blank"
          aria-hidden="true"
        />
        <span class="lv-rq-pos">{{ i + 1 }}</span>
        <img
          v-if="images[e.ref] && !blank.has(images[e.ref])"
          :src="images[e.ref]"
          :alt="e.itemName ?? e.ref"
          class="lv-rq-img is-zoomable"
          draggable="false"
          role="button"
          tabindex="0"
          title="Click to enlarge"
          @click="openImage(images[e.ref], e.itemName ?? e.ref)"
          @keydown.enter="openImage(images[e.ref], e.itemName ?? e.ref)"
          @load="checkImage"
          @error="blank.add(images[e.ref])"
        />
        <span
          v-else
          class="lv-rq-img is-empty"
          title="No model preview"
        ><v-icon
          size="20"
          aria-hidden="true"
        >view_in_ar</v-icon></span>
        <div class="lv-rq-body">
          <div class="lv-rq-item">
            <div
              class="lv-rq-name"
              :title="`${e.customerName} · ${e.ref}${e.itemName ? ` · ${e.itemName}` : ''}`"
            >
              <span class="lv-rq-order">#{{ e.orderNumber }} {{ shortUnit(e.ref) }}</span>
            </div>
            <div
              class="lv-rq-cust"
              :title="e.customerName"
            >{{ e.customerName }}</div>
          </div>
          <div class="lv-rq-badges lv-rq-prio">
            <LiveStatusBadge
              v-if="e.express"
              label="Express"
              tone="red"
              icon="bolt"
            />
            <LiveStatusBadge
              v-if="e.printFix"
              label="Print fix: waiting for the fixed file"
              tone="red"
              icon="build"
            />
            <LiveStatusBadge
              v-if="e.reprint"
              label="Reprint"
              tone="amber"
              icon="replay"
            />
            <LiveStatusBadge
              v-if="!e.fileReady && !e.printFix"
              :label="fileStateText(e.fileState)"
              :tone="e.fileState === 'error' || e.fileState === 'print_fix' ? 'red' : 'grey'"
              icon="cloud_download"
            />
            <span
              v-if="shipBy(e)"
              class="lv-rq-meta"
              :class="shipBy(e)!.tone ? `is-ship tone-${shipBy(e)!.tone}` : null"
              :title="shipBy(e)!.title"
            >Ship by {{ shipBy(e)!.text }}</span>
            <span
              v-else-if="!e.express && !e.printFix && !e.reprint"
              class="lv-rq-meta is-none"
            >No date</span>
            <LiveStartBy
              :ship-by="e.shipBy"
              :print-seconds="e.printSeconds"
              :print-seconds-from="e.printSecondsFrom"
              :print-time-factor="e.printTimeFactor"
              :now="now"
            />
          </div>
          <div class="lv-rq-badges lv-rq-dest">
            <span
              v-if="assignedTo[e.ref]"
              class="lv-rq-meta is-next"
              :title="`Suggested as the next print on ${assignedTo[e.ref]}`"
            >Next on {{ assignedTo[e.ref] }}</span>
            <span
              v-if="bestFor(e.ref) && bestFor(e.ref) !== assignedTo[e.ref]"
              class="lv-rq-meta is-best"
              title="The printer Suggest ranked first"
            >Suggested: {{ bestFor(e.ref) }}</span>
            <LiveStatusBadge
              v-if="e.routeProblem"
              :label="e.routeProblem"
              :title="e.routeProblem"
              tone="red"
              icon="report"
            />
            <LiveStatusBadge
              v-if="e.fileProblems.length"
              :label="`Check the file: ${e.fileProblems.join('. ')}`"
              :title="e.fileProblems.join('. ')"
              tone="amber"
              icon="find_in_page"
            />
            <LiveStatusBadge
              v-if="e.checks.length"
              :label="`Before printing: ${e.checks.join('. ')}`"
              :title="e.checks.join('. ')"
              tone="amber"
              icon="checklist"
            />
            <span
              v-if="e.goesTo && !assignedTo[e.ref]"
              class="lv-rq-meta is-route"
              title="Set by the colour routing table: 1 colour, 2-4 colours and 5+ colours each go to their own printer"
            >→ {{ e.goesTo }}</span>
          </div>
          <div class="lv-rq-cols">
            <span
              v-if="e.colours"
              class="lv-rq-meta"
            >{{ e.colours }}<span class="lv-rq-cols-word"> colour{{ e.colours === 1 ? '' : 's' }}</span></span>
          </div>
        </div>
        <div
          v-if="!noControls"
          class="lv-rq-actions"
        >
          <v-btn
            v-if="e.operationsUrl"
            :href="e.operationsUrl"
            target="_blank"
            rel="noopener noreferrer"
            size="small"
            variant="text"
            icon="open_in_new"
            title="Open this unit on the website (needs a website sign-in)"
            :aria-label="`Open ${e.ref} on the website`"
          />
          <LiveChecklist :unit-ref="e.ref" />
          <v-menu
            location="bottom end"
            :close-on-content-click="false"
            @update:model-value="(open: boolean) => open && void loadSuggestions(e.ref)"
          >
            <template #activator="{ props: menu }">
              <v-btn
                v-bind="menu"
                size="small"
                variant="text"
                :class="{ 'lv-rq-review': modern }"
                prepend-icon="lightbulb"
                :loading="busy === e.ref"
                :disabled="!printers.length || e.printFix"
                :title="
                  e.printFix
                    ? 'Waiting for the fixed file from the artist'
                    : 'Which printer suits it best, from the colours loaded and when each is free. Pick one once you\'ve sent it from the slicer.'
                "
                :aria-label="modern ? `Review job ${e.ref} and suggested printers` : `Suggest a printer for ${e.ref}`"
              ><span class="lv-rq-btn-text">{{ modern ? 'Review job' : 'Suggest' }}</span></v-btn>
            </template>
            <v-card
              class="lv-sg"
              width="380"
            >
              <div class="lv-sg-head">
                <div class="lv-sg-title">Best printer for #{{ e.orderNumber }} {{ shortUnit(e.ref) }}</div>
                <div class="lv-sg-sub">Fewest spool swaps first, then the soonest free. Units already sent to a
                  printer count as time before it is free.</div>
              </div>
              <v-progress-linear
                v-if="suggesting[e.ref] === 'loading'"
                indeterminate
                color="primary"
              />
              <div
                v-else-if="suggesting[e.ref] === 'error'"
                class="lv-sg-empty"
              >Could not rank the printers. Try again in a moment.</div>
              <v-list
                v-else
                density="compact"
                class="lv-sg-list"
              >
                <v-list-item
                  v-for="(s, i) in suggestionsFor(e.ref)"
                  :key="s.printerId"
                  :class="{ 'is-unsuitable': !s.suitable, 'is-best': s.suitable && i === 0 }"
                  :title="s.name"
                  :subtitle="shownReasons(s)"
                  lines="two"
                  @click="pick(e.ref, s.printerId)"
                >
                  <template #prepend>
                    <v-icon
                      :icon="!s.suitable ? 'block' : i === 0 ? 'star' : 'print'"
                      :color="!s.suitable ? undefined : i === 0 ? 'success' : undefined"
                      size="18"
                    />
                  </template>
                  <template #append>
                    <span
                      v-for="m in s.missing"
                      :key="m.color"
                      class="lv-sg-swatch"
                      :style="{ background: m.color }"
                      :title="`Load ${m.paletteName ?? m.color}`"
                    />
                    <span class="lv-sg-pick">Sent here</span>
                  </template>
                </v-list-item>
              </v-list>
              <div class="lv-sg-foot">Click a printer once you've sent the file to it from the slicer, or drag the
                card onto that printer.</div>
            </v-card>
          </v-menu>
          <v-btn
            size="small"
            variant="tonal"
            prepend-icon="download"
            :disabled="!e.fileReady"
            :loading="downloading === e.ref"
            :title="e.fileReady ? 'Download the 3MF print file' : fileStateText(e.fileState)"
            :aria-label="`Download the 3MF for ${e.ref}`"
            @click="emit('download', e.ref)"
          >3MF</v-btn>
        </div>
      </li>
    </ol>

    <div
      v-if="entries.length > limit"
      class="lv-rq-more"
    >
      <v-btn
        v-if="!wall"
        size="small"
        variant="text"
        @click="expanded = !expanded"
      >{{ expanded ? 'Show fewer' : `Show all ${entries.length}` }}</v-btn>
      <span v-else>+{{ entries.length - limit }} more</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { HeartfeltService, type PrinterSuggestion } from '@/backend/heartfelt.service'
import LiveChecklist from './LiveChecklist.vue'
import LiveStartBy from './LiveStartBy.vue'
import LiveStatusBadge from './LiveStatusBadge.vue'
import {
  fileStateText,
  isUnitDrag,
  shipByText,
  shortUnit,
  startUnitDrag,
  UNIT_DRAG_TYPE,
  type ReadyQueueEntry
} from './live-model'
import { isEmptyImage, useLiveImage } from './live-image'

const openImage = useLiveImage()

const props = defineProps<{
  modern?: boolean
  entries: ReadyQueueEntry[]
  shown: ReadyQueueEntry[]
  /** Unit ref → name of the printer it is suggested for next */
  assignedTo: Record<string, string>
  images: Record<string, string>
  downloading: string | null
  wall?: boolean
  /** Printers a unit can be marked as sent to */
  printers: { id: number; name: string }[]
  /** Ref of the unit being dragged, if any */
  draggingRef?: string | null
  /** Whether the unit being dragged is one already sent to a printer (it can be dropped back here) */
  draggingSent?: boolean
  /** Ref of the unit being saved */
  busy?: string | null
  /** View only (a guest): no dragging, Suggest or download */
  readonly?: boolean
  now: number
}>()

const noControls = computed(() => !!props.wall || !!props.readonly)

const emit = defineEmits<{
  download: [ref: string]
  send: [ref: string, printerId: number]
  unsend: [ref: string]
  'drag-start': [ref: string]
  'drag-end': []
}>()

function shipBy(e: ReadyQueueEntry) {
  return shipByText(e.shipBy, props.now)
}

/** Previews that failed to load or show nothing: the placeholder shows instead */
const blank = reactive(new Set<string>())

function checkImage(ev: Event) {
  const img = ev.target as HTMLImageElement
  if (isEmptyImage(img)) blank.add(img.getAttribute('src') ?? '')
}

/** A print-fix unit has no file to send from the slicer yet, so it cannot be dropped on a printer */
function canDrag(entry: ReadyQueueEntry) {
  return !noControls.value && !entry.printFix
}

function onDragStart(e: DragEvent, entry: ReadyQueueEntry) {
  if (!canDrag(entry)) {
    e.preventDefault()
    return
  }
  startUnitDrag(e, entry.ref)
  emit('drag-start', entry.ref)
}

// ---- Suggest: printers ranked for one unit ----
const suggestions = reactive<Record<string, PrinterSuggestion[]>>({})
const suggesting = reactive<Record<string, 'loading' | 'error' | 'done'>>({})

async function loadSuggestions(unitRef: string) {
  // Asked again each time the menu opens: printers finish and spools change
  suggesting[unitRef] = 'loading'
  try {
    suggestions[unitRef] = await HeartfeltService.suggestions(unitRef)
    suggesting[unitRef] = 'done'
  } catch {
    suggesting[unitRef] = 'error'
  }
}

/** Ranked printers, only those that can be picked (enabled ones on this page) */
function suggestionsFor(unitRef: string) {
  const ids = new Set(props.printers.map((p) => p.id))
  return (suggestions[unitRef] ?? []).filter((s) => ids.has(s.printerId))
}

/** Name of the printer ranked first, once Suggest has been opened for this unit */
function bestFor(unitRef: string): string | null {
  const [best] = suggestionsFor(unitRef)
  return best?.suitable ? best.name : null
}

/** The reasons worth reading: "Sliced for …" is the same for every printer that fits */
function shownReasons(s: PrinterSuggestion) {
  return s.reasons.filter((r) => !s.suitable || !r.startsWith('Sliced for ')).join(' · ')
}

function pick(unitRef: string, printerId: number) {
  emit('send', unitRef, printerId)
}

// ---- Drop a sent unit back here to undo ----
const dropOver = ref(false)
const canUnsendHere = computed(() => !noControls.value && !!props.draggingRef && !!props.draggingSent)

function onDragOver(e: DragEvent) {
  if (!canUnsendHere.value || !isUnitDrag(e)) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  dropOver.value = true
}

function onDragLeave(e: DragEvent) {
  const to = e.relatedTarget as Node | null
  if (!to || !(e.currentTarget as HTMLElement).contains(to)) dropOver.value = false
}

function onDrop(e: DragEvent) {
  const wasOver = dropOver.value
  dropOver.value = false
  if (!canUnsendHere.value || !isUnitDrag(e)) return
  e.preventDefault()
  const unitRef = e.dataTransfer?.getData(UNIT_DRAG_TYPE)
  if (unitRef && wasOver) emit('unsend', unitRef)
}

const expanded = defineModel<boolean>('expanded', { default: false })
const limit = computed(() => (props.wall ? 8 : 10))

</script>

<style scoped>
.lv-rq {
  container-type: inline-size;
  margin-top: 16px;
  background: var(--lv-surface);
  border: 1px solid var(--lv-border);
  border-radius: 10px;
  padding: 10px 12px;
}

.lv-rq-head {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-bottom: 8px;
}

.lv-rq-title {
  font-size: 0.95rem;
  font-weight: 600;
  margin: 0;
}

.lv-rq-count,
.lv-rq-hint {
  font-size: 0.75rem;
  color: var(--lv-text-2);
}

.lv-rq-empty {
  font-size: 0.85rem;
  color: var(--lv-text-2);
  padding: 6px 0;
}

.lv-rq-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.lv-rq.is-drop-ready {
  outline: 2px dashed color-mix(in srgb, var(--lv-blue) 55%, transparent);
  outline-offset: -2px;
}

.lv-rq.is-drop-ready > * {
  pointer-events: none;
}

.lv-rq.is-drop-over {
  outline: 3px solid var(--lv-blue);
  background: color-mix(in srgb, var(--lv-blue) 8%, var(--lv-surface));
}

.lv-rq-drop-hint {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--lv-blue);
}

.lv-rq-row.is-draggable {
  cursor: grab;
}

.lv-rq-row.is-draggable:hover {
  border-color: var(--lv-border-strong);
}

.lv-rq-row.is-dragging {
  opacity: 0.45;
}

.lv-rq-grip {
  flex: none;
  margin: 0 -6px 0 -4px;
  color: var(--lv-text-3);
}

.lv-rq-grip.is-blank {
  width: 16px;
}

/* Waiting on the artist: listed so it isn't forgotten, but it can't go to a printer yet */
.lv-rq-row.is-print-fix {
  border-style: dashed;
  border-color: color-mix(in srgb, var(--lv-red) 45%, var(--lv-border));
}

.lv-rq-row.is-print-fix .lv-rq-img,
.lv-rq-row.is-print-fix .lv-rq-pos {
  opacity: 0.6;
}

/* On a narrow card the buttons keep only their icons, so the name has room */
@container (max-width: 470px) {
  .lv-rq-btn-text {
    display: none;
  }

  .lv-rq-actions :deep(.v-btn__prepend) {
    margin-inline: 0;
  }
}

.lv-rq-row {
  container-type: inline-size;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  border-bottom: 1px solid var(--lv-border);
  min-width: 0;
}

.lv-rq-list .lv-rq-row:last-child {
  border-bottom: 0;
}

.lv-rq-list .lv-rq-row:hover {
  background: var(--lv-surface-2);
}

/* Column names over the rows, the same layout as a row */
.lv-rq-colhead {
  padding-block: 4px;
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--lv-text-3);
}

.lv-rq-colhead .lv-rq-img.is-head {
  height: 0;
  border: 0;
  background: none;
}

.lv-rq-pos {
  flex: none;
  width: 22px;
  text-align: center;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--lv-text-3);
  font-variant-numeric: tabular-nums;
}

.lv-rq-img {
  width: 44px;
  height: 44px;
  flex: none;
  object-fit: contain;
  border-radius: 6px;
  background: var(--lv-surface-3);
  border: 1px solid var(--lv-border);
}

.lv-rq-img.is-empty {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--lv-text-3);
}

.lv-rq-img.is-zoomable {
  cursor: zoom-in;
}

.lv-rq-body {
  flex: 1;
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1.4fr) 64px;
  align-items: center;
  gap: 4px 16px;
}

.lv-rq-item {
  min-width: 0;
}

.lv-rq-badges.lv-rq-prio,
.lv-rq-badges.lv-rq-dest {
  margin-top: 0;
}

.lv-rq-dest .lv-rq-meta {
  font-size: 0.8rem;
}

.lv-rq-meta.is-none {
  color: var(--lv-text-3);
}

.lv-rq-cols .lv-rq-meta {
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}

.lv-rq-cols-word {
  display: none;
}

/* A narrow row stacks its columns again, under the item, and drops the column names */
@container (max-width: 699.98px) {
  .lv-rq-body {
    display: flex;
    flex-wrap: wrap;
    column-gap: 8px;
  }

  .lv-rq-item {
    flex-basis: 100%;
  }

  .lv-rq-cols-word {
    display: inline;
  }

  .lv-rq-colhead {
    display: none;
  }

  /* The buttons take a line of their own, so the item keeps the width */
  .lv-rq-row {
    flex-wrap: wrap;
  }

  .lv-rq-body {
    flex-basis: 160px;
  }

  .lv-rq-actions {
    width: 100%;
  }
}

.lv-rq-name {
  font-size: 0.85rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-rq-order {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.lv-rq-cust {
  font-size: 0.8rem;
  color: var(--lv-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-rq-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin-top: 3px;
}

/* A long tag (e.g. why a unit cannot go yet) is cut short instead of running under the buttons */
.lv-rq-badges :deep(.lv-badge) {
  max-width: 100%;
  min-width: 0;
}

.lv-rq-badges :deep(.lv-badge > span) {
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-rq-meta {
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 0.72rem;
  color: var(--lv-text-2);
  white-space: nowrap;
}

.lv-rq-meta.is-ship {
  color: var(--lv-tone);
  font-weight: 600;
}

.lv-rq-meta.is-route {
  color: var(--lv-text);
  font-weight: 600;
}

.lv-rq-meta.is-next {
  color: var(--lv-blue);
  font-weight: 600;
}

.lv-rq-meta.is-best {
  color: var(--lv-green);
  font-weight: 600;
}

.lv-sg-head {
  padding: 10px 14px 6px;
}

.lv-sg-title {
  font-size: 0.9rem;
  font-weight: 600;
}

.lv-sg-sub,
.lv-sg-foot,
.lv-sg-empty {
  font-size: 0.72rem;
  opacity: 0.7;
}

.lv-sg-empty {
  padding: 8px 14px;
}

.lv-sg-foot {
  padding: 4px 14px 10px;
}

.lv-sg-list {
  max-height: 340px;
  overflow-y: auto;
}

.lv-sg-list :deep(.v-list-item-subtitle) {
  white-space: normal;
  -webkit-line-clamp: 3;
  line-clamp: 3;
}

.lv-sg-list .is-best :deep(.v-list-item-title) {
  font-weight: 600;
}

.lv-sg-list .is-unsuitable {
  opacity: 0.55;
}

.lv-sg-swatch {
  width: 12px;
  height: 12px;
  margin-left: 3px;
  border-radius: 3px;
  border: 1px solid rgba(127, 127, 127, 0.6);
}

.lv-sg-pick {
  margin-left: 8px;
  font-size: 0.7rem;
  font-weight: 600;
  white-space: nowrap;
  opacity: 0;
  color: rgb(var(--v-theme-primary));
}

.lv-sg-list :deep(.v-list-item:hover) .lv-sg-pick,
.lv-sg-list :deep(.v-list-item:focus-visible) .lv-sg-pick {
  opacity: 1;
}

.lv-rq-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  flex: none;
}

/* Fixed width while the columns show, so the column names line up with the rows */
@container (min-width: 700px) {
  .lv-rq-actions {
    width: 230px;
  }
}

.lv-rq-more {
  margin-top: 6px;
  font-size: 0.8rem;
  color: var(--lv-text-2);
}

</style>
