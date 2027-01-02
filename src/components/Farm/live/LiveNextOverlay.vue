<template>
  <!-- What a finished or idle printer needs, over its camera: the picture and base engraving of the next print -->
  <div
    class="lv-todo"
    :class="[`tone-${tone}`, { 'is-inline': inline, 'is-action-view': actionView }]"
  >
    <template v-if="image && !blank.has(image)">
      <img
        :src="image"
        :alt="name ?? ''"
        class="lv-todo-img"
        role="button"
        tabindex="0"
        title="Click to enlarge"
        @click="openImage(image, name ?? '')"
        @keydown.enter="openImage(image, name ?? '')"
        @load="checkImage"
        @error="blank.add(image)"
      />
    </template>
    <span
      v-else-if="name"
      class="lv-todo-img is-empty"
      title="No model preview"
    ><v-icon
      size="24"
      aria-hidden="true"
    >view_in_ar</v-icon></span>

    <div class="lv-todo-body">
      <div class="lv-todo-action">{{ action }}</div>
      <div
        v-if="name"
        class="lv-todo-name"
        :title="fullTitle"
      >{{ name }}</div>
      <div
        v-if="detail || badges.length || swatches.length || shipBy"
        class="lv-todo-meta"
      >
        <span
          v-if="detail"
          class="lv-todo-detail"
          :title="fullTitle"
        >{{ detail }}</span>
        <span
          v-for="b in badges"
          :key="b.key"
          class="lv-todo-badge"
          :class="`tone-${b.tone}`"
        ><v-icon size="12" aria-hidden="true">{{ b.icon }}</v-icon>{{ b.label }}</span>
        <span
          v-for="m in swatches"
          :key="m.color"
          class="lv-todo-swatch"
          role="img"
          :style="{ background: m.color }"
          :title="`Load ${[m.paletteName, m.type, m.color].filter(Boolean).join(' · ')}`"
          :aria-label="`Needs ${m.paletteName ?? m.color}`"
        />
        <span
          v-if="shipBy"
          class="lv-todo-ship"
          :class="shipBy.tone ? `tone-${shipBy.tone}` : null"
          :title="shipBy.title"
        >Ship {{ shipBy.text }}</span>
      </div>
      <div
        v-for="c in checks"
        :key="c"
        class="lv-todo-check"
      >Before printing: {{ c }}</div>
      <div
        v-if="risk"
        class="lv-todo-check"
      >{{ risk }}</div>
      <div
        v-if="night"
        class="lv-todo-night"
        :title="night.title"
      >{{ night.text }}</div>
    </div>

    <div
      v-if="operationsUrl || canDownload || canClearBed"
      class="lv-todo-actions"
    >
      <v-btn
        v-if="canClearBed"
        size="small"
        variant="flat"
        class="lv-todo-cleared"
        prepend-icon="check"
        :loading="clearingBed"
        title="The plate is empty: stop asking and let the next print start"
        @click="emit('bed-cleared')"
      >Bed cleared</v-btn>
      <LiveChecklist
        v-if="canDownload && unitRef"
        :unit-ref="unitRef"
        size="x-small"
      />
      <v-btn
        v-if="operationsUrl"
        :href="operationsUrl"
        target="_blank"
        rel="noopener noreferrer"
        size="x-small"
        variant="text"
        icon="open_in_new"
        title="Open this unit on the website (needs a website sign-in)"
        aria-label="Open this unit on the website"
      />
      <v-btn
        v-if="canDownload && inline"
        size="small"
        variant="flat"
        class="lv-todo-dl"
        prepend-icon="download"
        :loading="downloading"
        title="Download the 3MF print file"
        @click="emit('download')"
      >3MF</v-btn>
      <v-btn
        v-else-if="canDownload"
        size="x-small"
        variant="text"
        icon="download"
        :loading="downloading"
        title="Download the 3MF print file"
        aria-label="Download the 3MF print file"
        @click="emit('download')"
      />
    </div>
    <LiveSwapPlan
      v-if="plan && filaments"
      :suggestion="plan"
      :filaments="filaments"
      :can-unload="canUnload"
      :unloading="unloading"
      :on-dark="!inline"
      @unload="(e: number[]) => emit('unload', e)"
    />
  </div>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import type { NextPrintSuggestion } from '@/backend/heartfelt.service'
import type { ReadinessBadge, StatusStyle } from './live-model'
import { isEmptyImage, useLiveImage } from './live-image'
import LiveChecklist from './LiveChecklist.vue'
import LiveSwapPlan from './LiveSwapPlan.vue'
import type { LiveFilamentSlot } from '@/backend/farm.service'

defineProps<{
  /** "Clear the bed and print this" */
  action: string
  tone: StatusStyle['tone']
  /** The base engraving, else the product; none when nothing is matched to this printer */
  name?: string | null
  detail?: string
  fullTitle?: string
  image?: string
  /** The suggested unit, and its product's checks nobody has ticked yet */
  unitRef?: string
  checks?: string[]
  /** Why this printer is a doubtful choice for it */
  risk?: string | null
  badges: ReadinessBadge[]
  swatches: NextPrintSuggestion['missing']
  shipBy: { text: string; tone: StatusStyle['tone'] | null; title: string } | null
  /** What the next print does to the night, when that is worth a line */
  night?: { text: string; title: string } | null
  operationsUrl?: string | null
  canDownload?: boolean
  downloading?: boolean
  /** Under the camera in its own box, instead of over the picture */
  actionView?: boolean
  inline?: boolean
  /** The suggested next print, for its swap plan; none for a unit sent here from the slicer */
  plan?: NextPrintSuggestion | null
  /** The printer's slots now, for the swap plan */
  filaments?: LiveFilamentSlot[]
  canUnload?: boolean
  unloading?: boolean
  /** Finished and not yet cleared: offer "Bed cleared" */
  canClearBed?: boolean
  clearingBed?: boolean
}>()

const emit = defineEmits<{ download: []; unload: [extruders: number[]]; 'bed-cleared': [] }>()

const openImage = useLiveImage()

/** Previews that failed to load or show nothing: the placeholder shows instead */
const blank = reactive(new Set<string>())

function checkImage(ev: Event) {
  const img = ev.target as HTMLImageElement
  if (isEmptyImage(img)) blank.add(img.getAttribute('src') ?? '')
}
</script>

<style scoped>
/* Along the bottom of the camera, so the bed above it stays in view */
.lv-todo > :deep(.lv-swap) {
  flex-basis: 100%;
  min-width: 0;
}

.lv-todo-check {
  margin-top: 2px;
  font-size: 0.78rem;
  font-weight: 600;
  line-height: 1.3;
}

.lv-todo {
  flex-wrap: wrap;
  position: absolute;
  left: 6px;
  right: 6px;
  bottom: 6px;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 8px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--lv-tone) 75%, transparent);
  border-left-width: 4px;
  /* See-through, so the print on the bed shows behind it */
  background: rgba(11, 13, 16, 0.55);
  color: #fff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
}

.lv-todo-img {
  width: 64px;
  height: 64px;
  flex: none;
  object-fit: contain;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.12);
  cursor: zoom-in;
}

.lv-todo-img.is-empty {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.5);
  cursor: default;
}

.lv-todo-body {
  flex: 1;
  min-width: 0;
}

.lv-todo-action {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  line-height: 1.3;
  color: color-mix(in srgb, var(--lv-tone) 60%, #fff);
}

/* The base engraving names the figurine: up to two lines, so it is read rather than cut off */
.lv-todo-name {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
  font-size: 1.1rem;
  font-weight: 700;
  line-height: 1.2;
}

.lv-todo-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 8px;
  margin-top: 2px;
  font-size: 0.72rem;
  color: rgba(255, 255, 255, 0.75);
}

/* Wraps on a narrow card: cut off, it would lose the time */
.lv-todo-night {
  margin-top: 2px;
  font-size: 0.72rem;
  line-height: 1.3;
  color: rgba(255, 255, 255, 0.75);
}

.lv-todo-detail {
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-todo-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-weight: 600;
  white-space: nowrap;
  color: color-mix(in srgb, var(--lv-tone) 60%, #fff);
}

.lv-todo-swatch {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.6);
}

.lv-todo-ship {
  white-space: nowrap;
}

.lv-todo-ship.tone-amber,
.lv-todo-ship.tone-red {
  font-weight: 700;
  color: color-mix(in srgb, var(--lv-tone) 60%, #fff);
}

.lv-todo-actions {
  display: flex;
  flex-direction: column;
  flex: none;
}

/* Under the camera: a box of its own, tinted by the printer's state */
.lv-todo.is-inline {
  position: static;
  margin: 10px 10px 0;
  padding: 10px;
  gap: 12px;
  border: 0;
  background: color-mix(in srgb, var(--lv-tone) 14%, var(--lv-surface));
  color: var(--lv-text);
}

.lv-todo.is-inline .lv-todo-img {
  width: clamp(52px, 19cqi, 100px);
  height: auto;
  aspect-ratio: 1;
  background: color-mix(in srgb, var(--lv-tone) 18%, var(--lv-surface-2));
}

.lv-todo.is-inline .lv-todo-img.is-empty {
  color: color-mix(in srgb, var(--lv-tone) 50%, var(--lv-text-3));
}

.lv-todo.is-inline .lv-todo-action {
  color: color-mix(in srgb, var(--lv-tone) 75%, var(--lv-text));
}

.lv-todo.is-inline .lv-todo-name {
  font-size: 1rem;
}

.lv-todo.is-inline :is(.lv-todo-meta, .lv-todo-night) {
  color: var(--lv-text-2);
}

.lv-todo.is-inline .lv-todo-badge,
.lv-todo.is-inline .lv-todo-ship.tone-amber,
.lv-todo.is-inline .lv-todo-ship.tone-red {
  color: color-mix(in srgb, var(--lv-tone) 75%, var(--lv-text));
}

.lv-todo.is-inline .lv-todo-swatch {
  border-color: var(--lv-border-strong);
}

.lv-todo.is-inline .lv-todo-actions {
  flex-direction: row;
  align-items: center;
  gap: 2px;
}

/* Use the camera space for the upcoming model and keep the instructions together. */
.lv-todo.is-action-view {
  flex: 1 0 auto;
  align-content: center;
  row-gap: 14px;
}

.lv-todo.is-action-view .lv-todo-img {
  width: 100%;
  height: clamp(112px, 48cqi, 245px);
  padding: 10px;
  aspect-ratio: auto;
}

.lv-todo.is-action-view .lv-todo-action {
  font-size: 0.82rem;
}

.lv-todo.is-action-view .lv-todo-name {
  margin-top: 4px;
  font-size: clamp(1.1rem, 5cqi, 1.5rem);
}

.lv-todo.is-action-view > :deep(.lv-swap) {
  border-top: 1px solid var(--lv-border-strong);
  padding-top: 10px;
}

.lv-todo-cleared {
  background: #2e7d32 !important;
  color: #fff !important;
  text-shadow: none;
}

.lv-todo-dl {
  background: var(--lv-tone) !important;
  color: #111 !important;
  font-weight: 600;
}

@container lvcard (max-width: 399.98px) {
  .lv-todo.is-inline .lv-todo-actions {
    width: 100%;
    justify-content: flex-end;
  }
}

@container lvmedia (max-width: 359.98px) {
  .lv-todo {
    left: 4px;
    right: 4px;
    bottom: 4px;
    gap: 6px;
    padding: 4px 6px;
  }

  .lv-todo-img {
    width: 44px;
    height: 44px;
  }

  .lv-todo-action {
    font-size: 0.62rem;
  }

  .lv-todo-name {
    font-size: 0.85rem;
  }

  .lv-todo-meta,
  .lv-todo-night {
    font-size: 0.66rem;
  }

  .lv-todo-detail {
    display: none;
  }
}

@container lvmedia (max-width: 279.98px) {
  .lv-todo-img {
    width: 32px;
    height: 32px;
  }

  .lv-todo-meta {
    display: none;
  }
}
</style>
