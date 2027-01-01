<template>
  <section
    class="lv-nr"
    aria-label="Not ready to print yet"
  >
    <header class="lv-nr-head">
      <h2 class="lv-nr-title">Not ready yet</h2>
      <span class="lv-nr-count">{{ entries.length }} figurine{{ entries.length === 1 ? '' : 's' }} still with the
        artist</span>
      <v-spacer />
      <span
        v-if="!wall"
        class="lv-nr-hint"
      >Paid, but not at Ready to Print on the website. Nearest to ready first.</span>
    </header>

    <div
      v-if="!entries.length"
      class="lv-nr-empty"
    >Every paid figurine is at Ready to Print or past it.</div>

    <ol
      v-else
      class="lv-nr-list"
    >
      <li
        v-for="e in shown"
        :key="e.ref"
        class="lv-nr-row"
      >
        <img
          v-if="images[e.ref] && !blank.has(images[e.ref])"
          :src="images[e.ref]"
          :alt="e.itemName ?? e.ref"
          class="lv-nr-img is-zoomable"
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
          class="lv-nr-img is-empty"
          title="No model preview"
        ><v-icon
          size="18"
          aria-hidden="true"
        >view_in_ar</v-icon></span>
        <div class="lv-nr-body">
          <div class="lv-nr-item">
            <div
              class="lv-nr-name"
              :title="`${e.customerName} · ${e.ref}${e.itemName ? ` · ${e.itemName}` : ''}`"
            >
              <span class="lv-nr-order">#{{ e.orderNumber }} {{ shortUnit(e.ref) }}</span>
            </div>
            <div
              class="lv-nr-cust"
              :title="e.customerName"
            >{{ e.customerName }}</div>
          </div>
          <div class="lv-nr-badges">
            <LiveStatusBadge
              :label="e.stageLabel"
              :tone="e.stageTone"
            />
            <LiveStatusBadge
              v-if="e.express"
              label="Express"
              tone="red"
              icon="bolt"
            />
            <span
              v-if="shipBy(e)"
              class="lv-nr-meta"
              :class="shipBy(e)!.tone ? `is-ship tone-${shipBy(e)!.tone}` : null"
              :title="shipBy(e)!.title"
            >Ship by {{ shipBy(e)!.text }}</span>
            <LiveStartBy
              :ship-by="e.shipBy"
              :print-seconds="e.printSeconds"
              :print-seconds-from="e.printSecondsFrom"
              :print-time-factor="e.printTimeFactor"
              :now="now"
            />
            <span
              v-if="e.colours"
              class="lv-nr-meta"
            >{{ e.colours }} colour{{ e.colours === 1 ? '' : 's' }}</span>
          </div>
        </div>
        <v-btn
          v-if="!noControls && e.operationsUrl"
          :href="e.operationsUrl"
          target="_blank"
          rel="noopener noreferrer"
          size="small"
          variant="text"
          icon="open_in_new"
          title="Open this unit on the website (needs a website sign-in)"
          :aria-label="`Open ${e.ref} on the website`"
        />
      </li>
    </ol>

    <div
      v-if="entries.length > limit"
      class="lv-nr-more"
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
import { computed, reactive } from 'vue'
import LiveStartBy from './LiveStartBy.vue'
import LiveStatusBadge from './LiveStatusBadge.vue'
import { shipByText, shortUnit, type NotReadyEntry } from './live-model'
import { isEmptyImage, useLiveImage } from './live-image'

const openImage = useLiveImage()

const props = defineProps<{
  entries: NotReadyEntry[]
  images: Record<string, string>
  wall?: boolean
  readonly?: boolean
  now: number
}>()

const noControls = computed(() => !!props.wall || !!props.readonly)
const expanded = defineModel<boolean>('expanded', { default: false })
const limit = computed(() => (props.wall ? 6 : 8))
const shown = computed(() =>
  expanded.value && !props.wall ? props.entries : props.entries.slice(0, limit.value)
)

function shipBy(e: NotReadyEntry) {
  return shipByText(e.shipBy, props.now)
}

/** Previews that failed to load or show nothing: the placeholder shows instead */
const blank = reactive(new Set<string>())

function checkImage(ev: Event) {
  const img = ev.target as HTMLImageElement
  if (isEmptyImage(img)) blank.add(img.getAttribute('src') ?? '')
}

</script>

<style scoped>
.lv-nr {
  margin-top: 12px;
  background: var(--lv-surface);
  border: 1px solid var(--lv-border);
  border-radius: 10px;
  padding: 10px 12px;
}

.lv-nr-head {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-bottom: 6px;
}

.lv-nr-title {
  font-size: 0.95rem;
  font-weight: 600;
  margin: 0;
}

.lv-nr-count,
.lv-nr-hint,
.lv-nr-empty,
.lv-nr-more {
  font-size: 0.75rem;
  color: var(--lv-text-2);
}

.lv-nr-empty {
  font-size: 0.85rem;
  padding: 6px 0;
}

.lv-nr-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.lv-nr-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--lv-border);
  min-width: 0;
}

.lv-nr-row:last-child {
  border-bottom: 0;
}

.lv-nr-img {
  width: 36px;
  height: 36px;
  flex: none;
  object-fit: contain;
  border-radius: 6px;
  background: var(--lv-surface-3);
  border: 1px solid var(--lv-border);
  opacity: 0.8;
}

.lv-nr-img.is-empty {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--lv-text-3);
}

.lv-nr-img.is-zoomable {
  cursor: zoom-in;
}

.lv-nr-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 16px;
}

.lv-nr-item {
  flex: 1 1 160px;
  min-width: 0;
}

.lv-nr-name {
  font-size: 0.85rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-nr-order {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.lv-nr-cust {
  font-size: 0.8rem;
  color: var(--lv-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-nr-badges {
  flex: 2 1 200px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-width: 0;
}

.lv-nr-meta {
  font-size: 0.75rem;
  color: var(--lv-text-2);
  white-space: nowrap;
}

.lv-nr-meta.is-ship {
  color: var(--lv-tone);
  font-weight: 600;
}

.lv-nr-more {
  margin-top: 6px;
}
</style>
