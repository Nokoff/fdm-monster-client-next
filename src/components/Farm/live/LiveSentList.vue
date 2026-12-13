<template>
  <div
    class="lv-sent"
    :class="{ 'is-compact': compact }"
  >
    <div class="lv-sent-label">Sent to this printer</div>
    <ul class="lv-sent-list">
      <li
        v-for="e in entries"
        :key="e.ref"
        class="lv-sent-row"
        :class="{ 'is-draggable': draggable }"
        :draggable="draggable ? 'true' : undefined"
        :title="draggable ? 'Drag onto another printer, or back onto Up next to undo' : undefined"
        @dragstart="onDragStart($event, e.ref)"
        @dragend="emit('drag-end')"
      >
        <img
          v-if="images[e.ref] && !compact"
          :src="images[e.ref]"
          :alt="e.itemName ?? e.ref"
          class="lv-sent-img"
          draggable="false"
          role="button"
          tabindex="0"
          title="Click to enlarge"
          @click="openImage(images[e.ref], e.itemName ?? e.ref)"
          @keydown.enter="openImage(images[e.ref], e.itemName ?? e.ref)"
        />
        <div class="lv-sent-body">
          <div
            class="lv-sent-title"
            :title="`${e.customerName} · ${e.ref}${e.itemName ? ` · ${e.itemName}` : ''}`"
          >
            <span class="lv-sent-order">#{{ e.orderNumber }} {{ shortUnit(e.ref) }}</span>
            <span class="lv-sent-cust">{{ e.customerName }}</span>
          </div>
          <div
            v-if="!compact"
            class="lv-sent-badges"
          >
            <LiveStatusBadge
              v-if="e.express"
              label="Express"
              tone="red"
              icon="bolt"
            />
            <LiveStatusBadge
              v-if="e.reprint"
              label="Reprint"
              tone="amber"
              icon="replay"
            />
            <span
              v-if="e.colours"
              class="lv-sent-meta"
            >{{ e.colours }} colour{{ e.colours === 1 ? '' : 's' }}</span>
            <span
              v-if="shipBy(e)"
              class="lv-sent-meta"
              :class="shipBy(e)!.tone ? `is-ship tone-${shipBy(e)!.tone}` : null"
              :title="shipBy(e)!.title"
            >Ship by {{ shipBy(e)!.text }}</span>
          </div>
        </div>
        <v-btn
          v-if="!compact && !readonly"
          size="x-small"
          variant="text"
          icon="close"
          :loading="busy === e.ref"
          title="Not sent to this printer: put it back in Up next"
          :aria-label="`Put ${e.ref} back in Up next`"
          @click="emit('unsend', e.ref)"
        />
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import LiveStatusBadge from './LiveStatusBadge.vue'
import { shipByText, shortUnit, startUnitDrag, type ReadyQueueEntry } from './live-model'
import { useLiveImage } from './live-image'

const openImage = useLiveImage()

const props = defineProps<{
  entries: ReadyQueueEntry[]
  images: Record<string, string>
  compact?: boolean
  draggable?: boolean
  /** View only: no undo button */
  readonly?: boolean
  /** Ref of the unit being saved */
  busy?: string | null
  now: number
}>()

const emit = defineEmits<{ unsend: [ref: string]; 'drag-start': [ref: string]; 'drag-end': [] }>()

function shipBy(e: ReadyQueueEntry) {
  return shipByText(e.shipBy, props.now)
}

function onDragStart(e: DragEvent, ref: string) {
  if (!props.draggable) return
  startUnitDrag(e, ref)
  emit('drag-start', ref)
}
</script>

<style scoped>
.lv-sent {
  padding: 5px 10px;
  background: color-mix(in srgb, var(--lv-blue) 7%, transparent);
}

.lv-sent-label {
  font-size: 0.68rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--lv-blue);
  margin-bottom: 4px;
}

.lv-sent-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.lv-sent-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.lv-sent-row.is-draggable {
  cursor: grab;
}

.lv-sent-img {
  width: 36px;
  height: 36px;
  flex: none;
  object-fit: contain;
  border-radius: 6px;
  background: var(--lv-surface-2);
  border: 1px solid var(--lv-border);
  cursor: zoom-in;
}

.lv-sent-body {
  flex: 1;
  min-width: 0;
}

.lv-sent-title {
  font-size: 0.85rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-sent-order {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.lv-sent-cust {
  margin-left: 6px;
  color: var(--lv-text-2);
}

.lv-sent-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin-top: 2px;
}

.lv-sent-meta {
  font-size: 0.72rem;
  color: var(--lv-text-2);
  white-space: nowrap;
}

.lv-sent-meta.is-ship {
  color: var(--lv-tone);
  font-weight: 600;
}

.lv-sent.is-compact {
  padding-block: 4px;
}

@container lvcard (max-width: 279.98px) {
  .lv-sent {
    padding-inline: 6px;
  }

  .lv-sent-img {
    display: none;
  }
}
</style>
