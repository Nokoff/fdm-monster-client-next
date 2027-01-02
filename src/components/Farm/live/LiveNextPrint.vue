<template>
  <div
    class="lv-next"
    :class="{ 'is-compact': compact }"
  >
    <div
      v-if="!suggestion"
      class="lv-next-none"
      title="No upcoming job matched to this printer"
    >Up next: Unassigned</div>
    <div
      v-else
      class="lv-next-row"
    >
      <img
        v-if="image && !blank.has(image)"
        :src="image"
        :alt="name"
        class="lv-next-img is-zoomable"
        role="button"
        tabindex="0"
        title="Click to enlarge"
        @click="openImage(image, name)"
        @keydown.enter="openImage(image, name)"
        @load="checkImage"
        @error="blank.add(image)"
      />
      <span
        v-else-if="!compact"
        class="lv-next-img is-empty"
        title="No model preview"
      ><v-icon
        size="20"
        aria-hidden="true"
      >view_in_ar</v-icon></span>
      <div class="lv-next-body">
        <div
          class="lv-next-title"
          :title="fullTitle"
        >
          <span class="lv-next-label">{{ label }}:</span>
          <span class="lv-next-order">#{{ suggestion.orderNumber }} {{ shortUnit(suggestion.ref) }}</span>
          <span
            v-if="productName"
            class="lv-next-item"
          >{{ productName }}</span>
        </div>
        <div
          v-if="suggestion.engraving"
          class="lv-next-engraving"
          :title="`Base engraving: ${suggestion.engraving}`"
        >{{ suggestion.engraving }}</div>
        <div class="lv-next-badges">
          <LiveStatusBadge
            v-for="b in readiness"
            :key="b.key"
            :label="b.label"
            :tone="b.tone"
            :icon="b.icon"
          />
          <span
            v-if="suggestion.missing.length && !planShown"
            class="lv-next-missing"
          >
            <v-tooltip
              v-for="m in suggestion.missing"
              :key="m.color"
              location="top"
              :text="`Load ${[m.paletteName, m.type, m.color].filter(Boolean).join(' · ')}`"
            >
              <template #activator="{ props: tip }">
                <span
                  v-bind="tip"
                  class="lv-next-swatch"
                  :style="{ background: m.color }"
                  tabindex="0"
                  :aria-label="`Needs ${m.paletteName ?? m.color}`"
                />
              </template>
            </v-tooltip>
          </span>
          <span
            v-if="!compact && suggestion.neededColours"
            class="lv-next-meta"
          >{{ suggestion.matchedColours }}/{{ suggestion.neededColours }} colours loaded</span>
          <span
            v-else-if="!compact && suggestion.colours"
            class="lv-next-meta"
          >{{ suggestion.colours }} colour{{ suggestion.colours === 1 ? '' : 's' }}</span>
          <span
            v-if="shipBy"
            class="lv-next-meta"
            :class="shipBy.tone ? `is-ship tone-${shipBy.tone}` : null"
            :title="shipBy.title"
          >Ship by {{ shipBy.text }}</span>
        </div>
        <div
          v-for="text in notes"
          :key="text"
          class="lv-next-short"
        >{{ text }}</div>
        <div
          v-if="night"
          class="lv-next-night"
          :title="night.title"
        >{{ night.text }}</div>
      </div>
      <div
        v-if="!compact"
        class="lv-next-actions"
      >
        <v-btn
          v-if="suggestion.operationsUrl"
          :href="suggestion.operationsUrl"
          target="_blank"
          rel="noopener noreferrer"
          size="x-small"
          variant="text"
          icon="open_in_new"
          title="Open this unit on the website (needs a website sign-in)"
          :aria-label="`Open ${suggestion.ref} on the website`"
        />
        <LiveChecklist
          v-if="canDownload !== false"
          :unit-ref="suggestion.ref"
          size="x-small"
        />
        <v-btn
          v-if="canDownload !== false"
          size="x-small"
          variant="text"
          icon="download"
          :loading="downloading"
          title="Download the 3MF print file"
          :aria-label="`Download the 3MF for ${suggestion.ref}`"
          @click="emit('download')"
        />
      </div>
      <LiveSwapPlan
        v-if="!compact && filaments"
        :suggestion="suggestion"
        :filaments="filaments"
        :can-unload="canUnload"
        :unloading="unloading"
        @unload="(e: number[]) => emit('unload', e)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import type { NextPrintSuggestion } from '@/backend/heartfelt.service'
import LiveChecklist from './LiveChecklist.vue'
import LiveStatusBadge from './LiveStatusBadge.vue'
import LiveSwapPlan from './LiveSwapPlan.vue'
import type { LiveFilamentSlot } from '@/backend/farm.service'
import { hasSwapPlan, nightText, readinessOf, riskText, shipByText, shortageTexts, shortUnit } from './live-model'
import { isEmptyImage, useLiveImage } from './live-image'

const openImage = useLiveImage()

/** Previews that failed to load or show nothing: the placeholder shows instead */
const blank = reactive(new Set<string>())

function checkImage(ev: Event) {
  const img = ev.target as HTMLImageElement
  if (isEmptyImage(img)) blank.add(img.getAttribute('src') ?? '')
}

const props = defineProps<{
  suggestion: NextPrintSuggestion | null
  image?: string
  label: string
  compact?: boolean
  downloading?: boolean
  /** False for view-only guests: the 3MF stays with people who print */
  canDownload?: boolean
  now: number
  /** The printer's slots now, for the swap plan */
  filaments?: LiveFilamentSlot[]
  canUnload?: boolean
  unloading?: boolean
}>()

const emit = defineEmits<{ download: []; unload: [extruders: number[]] }>()

/** The website's long product title only shows when it has no short name */
const productName = computed(() => props.suggestion?.shortName || props.suggestion?.itemName || '')
const name = computed(() => props.suggestion?.engraving || productName.value || props.suggestion?.ref || '')
/** Hovering still tells the full product name */
const fullTitle = computed(() => {
  const s = props.suggestion
  return s ? [s.customerName, s.ref, s.itemName].filter(Boolean).join(' · ') : ''
})

const shipBy = computed(() => shipByText(props.suggestion?.shipBy, props.now))

const notes = computed(() => [
  ...(props.suggestion?.checks ?? []).map((c) => `Before printing: ${c}`),
  ...(props.suggestion?.fileProblems ?? []),
  ...shortageTexts(props.suggestion),
  ...[riskText(props.suggestion)].filter((t) => t !== null)
])

const night = computed(() => nightText(props.suggestion, props.now))

/** The swap plan below shows each filament change, so the badge and swatches leave them to it */
const planShown = computed(() => !props.compact && !!props.filaments && !!props.suggestion && hasSwapPlan(props.suggestion))

const readiness = computed(() => (props.suggestion ? readinessOf(props.suggestion, planShown.value) : []))
</script>

<style scoped>
.lv-next {
  margin: 6px 10px 2px;
  padding: 9px 10px;
  border-radius: 8px;
  background: var(--lv-surface-2);
}

.lv-next-row > :deep(.lv-swap) {
  grid-column: 1 / -1;
}

.lv-next-label {
  margin-right: 4px;
  color: var(--lv-text-3);
}

.lv-next-none {
  font-size: 0.75rem;
  color: var(--lv-text-2);
}

.lv-next-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
}

.lv-next-img {
  width: clamp(52px, 16cqi, 84px);
  max-height: 84px;
  aspect-ratio: 1;
  height: auto;
  object-fit: contain;
  border-radius: 6px;
  background: var(--lv-surface-2);
  border: 1px solid var(--lv-border);
}

.lv-next-img.is-empty {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--lv-text-3);
}

.lv-next-img.is-zoomable {
  cursor: zoom-in;
}

.lv-next-body {
  grid-column: 2;
  min-width: 0;
}

.lv-next-title {
  font-size: 0.85rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-next-item {
  margin-left: 6px;
}

/* The base engraving names the figurine: up to two lines, so it is read rather than cut off */
.lv-next-engraving {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
  font-size: 0.85rem;
  font-weight: 600;
  line-height: 1.25;
}

.lv-next-order {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.lv-next-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin-top: 3px;
}

.lv-next-missing {
  display: inline-flex;
  gap: 3px;
}

.lv-next-swatch {
  width: 14px;
  height: 14px;
  border-radius: 3px;
  border: 1px solid rgba(127, 127, 127, 0.6);
}

.lv-next-meta {
  font-size: 0.72rem;
  color: var(--lv-text-2);
  white-space: nowrap;
}

/* The amber of a "Swap filament" badge: it asks for the same */
.lv-next-short {
  margin-top: 2px;
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 1.3;
  color: var(--lv-amber);
}

/* Wraps on a narrow card: cut off, it would lose the time */
.lv-next-night {
  margin-top: 2px;
  font-size: 0.72rem;
  line-height: 1.3;
  color: var(--lv-text-2);
}

.lv-next-meta.is-ship {
  color: var(--lv-tone);
  font-weight: 600;
}

.lv-next-actions {
  display: flex;
  flex-direction: column;
}

.lv-next.is-compact {
  margin-block: 4px 0;
  padding-block: 3px;
}

@container lvcard (max-width: 359.98px) {
  .lv-next {
    margin-inline: 8px;
    padding-inline: 6px;
  }

  .lv-next-img {
    width: 32px;
    height: 32px;
  }

  .lv-next-row {
    gap: 6px;
  }

  .lv-next-title,
  .lv-next-engraving {
    font-size: 0.78rem;
  }
}

@container lvcard (max-width: 279.98px) {
  .lv-next {
    padding-inline: 6px;
  }

  .lv-next-meta {
    display: none;
  }
}
</style>
