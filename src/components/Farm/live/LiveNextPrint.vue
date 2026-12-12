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
        v-if="image && !compact"
        :src="image"
        :alt="suggestion.itemName ?? suggestion.ref"
        class="lv-next-img is-zoomable"
        role="button"
        tabindex="0"
        title="Click to enlarge"
        @click="openImage(image, suggestion.itemName ?? suggestion.ref)"
        @keydown.enter="openImage(image, suggestion.itemName ?? suggestion.ref)"
      />
      <div class="lv-next-body">
        <div
          class="lv-next-title"
          :title="`${suggestion.customerName} · ${suggestion.ref}${suggestion.itemName ? ` · ${suggestion.itemName}` : ''}`"
        >
          <span class="lv-next-label">{{ label }}:</span>
          <span class="lv-next-order">#{{ suggestion.orderNumber }} {{ shortUnit(suggestion.ref) }}</span>
          <span
            v-if="suggestion.itemName"
            class="lv-next-item"
          >{{ suggestion.itemName }}</span>
        </div>
        <div class="lv-next-badges">
          <LiveStatusBadge
            v-for="b in readiness"
            :key="b.key"
            :label="b.label"
            :tone="b.tone"
            :icon="b.icon"
          />
          <span
            v-if="suggestion.missing.length"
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
            v-if="suggestion.shipBy"
            class="lv-next-meta"
          >Ship by {{ suggestion.shipBy }}</span>
        </div>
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
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { NextPrintSuggestion } from '@/backend/heartfelt.service'
import LiveStatusBadge from './LiveStatusBadge.vue'
import { readinessOf, shortUnit } from './live-model'
import { useLiveImage } from './live-image'

const openImage = useLiveImage()

const props = defineProps<{
  suggestion: NextPrintSuggestion | null
  image?: string
  label: string
  compact?: boolean
  downloading?: boolean
  /** False for view-only guests: the 3MF stays with people who print */
  canDownload?: boolean
}>()

const emit = defineEmits<{ download: [] }>()

const readiness = computed(() => (props.suggestion ? readinessOf(props.suggestion) : []))
</script>

<style scoped>
.lv-next {
  padding: 3px 10px 4px;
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
  display: flex;
  align-items: center;
  gap: 10px;
}

.lv-next-img {
  width: 44px;
  height: 44px;
  flex: none;
  object-fit: contain;
  border-radius: 6px;
  background: var(--lv-surface-2);
  border: 1px solid var(--lv-border);
}

.lv-next-img.is-zoomable {
  cursor: zoom-in;
}

.lv-next-body {
  flex: 1;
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

.lv-next-actions {
  display: flex;
  flex: none;
}

.lv-next.is-compact {
  padding-block: 2px 3px;
}

@container lvcard (max-width: 359.98px) {
  .lv-next {
    padding-inline: 8px;
  }

  .lv-next-img {
    width: 32px;
    height: 32px;
  }

  .lv-next-row {
    gap: 6px;
  }

  .lv-next-title {
    font-size: 0.78rem;
  }
}

@container lvcard (max-width: 279.98px) {
  .lv-next {
    padding-inline: 6px;
  }

  .lv-next-img,
  .lv-next-meta {
    display: none;
  }
}
</style>
