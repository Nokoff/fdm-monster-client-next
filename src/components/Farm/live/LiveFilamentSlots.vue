<template>
  <div
    class="lv-slots"
    role="list"
    aria-label="Loaded filament"
  >
    <span
      v-if="singleColour && !slots.length"
      class="lv-slots-empty"
    >Single colour · no spool loaded</span>
    <span
      v-else-if="noSpoolInNozzle"
      class="lv-slots-empty"
      title="Nothing is in the nozzle yet: these are the spools loaded in the AMS, which it feeds by itself"
    >None in the nozzle · AMS:</span>
    <span
      v-else-if="!slots.length"
      class="lv-slots-empty"
    >No filament info</span>
    <v-tooltip
      v-for="f in slots"
      :key="f.label"
      location="top"
      :text="slotTitle(f)"
    >
      <template #activator="{ props: tip }">
        <span
          v-bind="tip"
          role="listitem"
          class="lv-slot"
          :class="{ 'is-active': f.active, 'is-empty': !f.loaded }"
          :aria-label="slotTitle(f)"
          tabindex="0"
        >
          <span
            class="lv-swatch"
            :style="f.loaded && f.color ? { background: f.color } : undefined"
          />
          <span class="lv-slot-label">{{ shortLabel(f.label) }}</span>
          <span
            v-if="detailed && f.loaded && f.type"
            class="lv-slot-type"
          >{{ f.type }}</span>
          <span
            v-if="detailed && f.remainingPercent !== null"
            class="lv-slot-type"
          >{{ f.remainingPercent }}%</span>
        </span>
      </template>
    </v-tooltip>
  </div>
</template>

<script setup lang="ts">
import type { LiveFilamentSlot } from '@/backend/farm.service'

defineProps<{
  slots: LiveFilamentSlot[]
  singleColour: boolean
  /** A single-colour printer with nothing in the nozzle: the slots are its loaded AMS trays */
  noSpoolInNozzle?: boolean
  detailed?: boolean
}>()

/** "AMS 1·3" → "1·3" keeps chips narrow; the full label is in the tooltip */
function shortLabel(label: string) {
  return label.replace(/^AMS\s*/i, '').replace(/^External$/i, 'Ext')
}

function slotTitle(f: LiveFilamentSlot) {
  if (!f.loaded) return `${f.label}: empty`
  return [
    `${f.label}: ${f.name ?? f.type ?? 'filament'}`,
    f.type && f.name && f.name !== f.type ? f.type : null,
    f.color,
    f.remainingPercent !== null ? `${f.remainingPercent}% left` : null,
    f.active ? 'printing now' : f.inNozzle ? 'in the nozzle' : null
  ]
    .filter(Boolean)
    .join(' · ')
}
</script>

<style scoped>
.lv-slots {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.lv-slots-empty {
  font-size: 0.75rem;
  color: var(--lv-text-2);
}

.lv-slot {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 22px;
  padding: 0 7px 0 4px;
  border-radius: 5px;
  border: 1px solid var(--lv-border);
  background: var(--lv-surface-2);
  font-size: 0.72rem;
  color: var(--lv-text-2);
  font-variant-numeric: tabular-nums;
}

.lv-slot:focus-visible {
  outline: 2px solid var(--lv-blue);
}

.lv-slot.is-active {
  border-color: var(--lv-text-2);
  color: var(--lv-text);
}

.lv-swatch {
  width: 13px;
  height: 13px;
  border-radius: 3px;
  border: 1px solid rgba(127, 127, 127, 0.55);
  flex: none;
}

.lv-slot.is-empty .lv-swatch {
  background: repeating-linear-gradient(135deg, transparent 0 3px, rgba(127, 127, 127, 0.5) 3px 4px);
}

.lv-slot.is-empty {
  opacity: 0.6;
}

.lv-slot-label {
  font-weight: 600;
}

/* Narrow cards: tighter chips so the toolheads stay on one row */
@container lvcard (max-width: 359.98px) {
  .lv-slots {
    gap: 3px;
  }

  .lv-slot {
    gap: 3px;
    height: 20px;
    padding: 0 4px 0 3px;
    font-size: 0.68rem;
  }

  .lv-swatch {
    width: 12px;
    height: 12px;
  }
}

@container lvcard (max-width: 279.98px) {
  .lv-slots {
    gap: 2px;
  }

  .lv-slot {
    gap: 2px;
    padding: 0 2px;
  }
}
</style>
