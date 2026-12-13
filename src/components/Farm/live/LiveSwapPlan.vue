<template>
  <!-- What is in the printer, what the next print uses, and which spools to swap -->
  <div
    v-if="rows.length || model.length"
    class="lv-swap"
    :class="{ 'on-dark': onDark }"
  >
    <div
      v-if="model.length"
      class="lv-swap-model"
    >
      <span class="lv-swap-head">Model</span>
      <span
        v-for="(m, i) in model"
        :key="`${m.color}-${i}`"
        class="lv-swap-sw"
        role="img"
        :style="{ background: m.color }"
        :title="colourText(m)"
        :aria-label="colourText(m)"
      />
      <span
        v-if="!checked"
        class="lv-swap-note"
        title="The unsliced project lists more colours than the print uses: slice it to see the exact swaps"
      >project lists {{ model.length }}, swaps known once sliced</span>
    </div>

    <div
      v-if="rows.length"
      class="lv-swap-slots"
    >
      <span class="lv-swap-head">Printer</span>
      <span
        v-for="r in rows"
        :key="r.label"
        class="lv-swap-slot"
        :class="`is-${r.action}`"
        :title="r.title"
      >
        <span class="lv-swap-label">{{ r.label }}</span>
        <span
          class="lv-swap-sw"
          :class="{ 'is-empty': !r.color }"
          :style="r.color ? { background: r.color } : null"
        />
        <template v-if="r.action === 'swap' && r.want">
          <v-icon
            size="12"
            aria-hidden="true"
          >arrow_forward</v-icon>
          <span
            class="lv-swap-sw"
            :style="{ background: r.want.color }"
          />
        </template>
        <v-icon
          v-else-if="r.action === 'keep'"
          size="12"
          class="lv-swap-ok"
          aria-hidden="true"
        >check</v-icon>
      </span>
    </div>

    <div
      v-if="canUnload && toUnload.length"
      class="lv-swap-actions"
    >
      <template v-if="!confirming">
        <v-btn
          size="x-small"
          variant="tonal"
          prepend-icon="eject"
          :loading="unloading"
          :title="`Unload ${toUnload.map((r) => r.label).join(', ')} so the spools can be swapped`"
          @click="confirming = true"
        >Unload {{ toUnload.map((r) => r.label).join(', ') }} for swap</v-btn>
      </template>
      <template v-else>
        <span class="lv-swap-confirm">Heat and unload {{ toUnload.map((r) => r.label).join(', ') }}?</span>
        <v-btn
          size="x-small"
          variant="flat"
          color="warning"
          @click="unload"
        >Unload</v-btn>
        <v-btn
          size="x-small"
          variant="text"
          @click="confirming = false"
        >Cancel</v-btn>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LiveFilamentSlot } from '@/backend/farm.service'
import type { FilamentWant, NextPrintSuggestion, SlotPlan } from '@/backend/heartfelt.service'
import { swapExtruders } from './live-model'

const props = defineProps<{
  suggestion: NextPrintSuggestion
  /** The printer's slots now, shown when the server worked out no plan */
  filaments: LiveFilamentSlot[]
  /** A Klipper printer that is free, and someone who may control it */
  canUnload?: boolean
  unloading?: boolean
  /** Over the camera picture */
  onDark?: boolean
}>()

const emit = defineEmits<{ unload: [extruders: number[]] }>()

const confirming = ref(false)

function colourText(c: { color: string | null; type: string | null; paletteName?: string | null }) {
  return [c.paletteName, c.type, c.color].filter(Boolean).join(' · ') || 'Empty'
}

const checked = computed(() => props.suggestion.coloursChecked !== false)
const model = computed(() => props.suggestion.modelColours ?? [])

const plan = computed<SlotPlan[]>(
  () =>
    props.suggestion.slots?.length
      ? props.suggestion.slots
      : props.filaments.map((f) => ({
        label: f.label,
        color: f.loaded ? f.color : null,
        type: f.loaded ? f.type : null,
        loaded: f.loaded && !!f.color,
        action: 'free' as const,
        want: null
      }))
)

const rows = computed(() =>
  plan.value.map((s) => {
    const now = s.color ? colourText(s) : 'Empty'
    let title = `${s.label}: ${now}`
    if (s.action === 'keep') title += ' · used by the next print'
    else if (s.action === 'swap' && s.want) title += ` → load ${colourText(s.want as FilamentWant)}`
    else if (props.suggestion.slots?.length) title += ' · not used by the next print'
    return { ...s, title }
  })
)

/** Slots holding a spool that must come out for the swap */
const toUnload = computed(() => plan.value.filter((s) => s.action === 'swap' && s.loaded && swapExtruders([s]).length))

function unload() {
  confirming.value = false
  emit('unload', swapExtruders(toUnload.value))
}
</script>

<style scoped>
.lv-swap {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-top: 4px;
  font-size: 0.72rem;
  color: var(--lv-text-2);
}

.lv-swap.on-dark {
  color: rgba(255, 255, 255, 0.8);
}

.lv-swap-model,
.lv-swap-slots,
.lv-swap-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px 6px;
}

.lv-swap-head {
  min-width: 42px;
  font-weight: 600;
}

.lv-swap-sw {
  display: inline-block;
  width: 13px;
  height: 13px;
  border-radius: 3px;
  border: 1px solid rgba(127, 127, 127, 0.6);
}

.lv-swap-sw.is-empty {
  background: repeating-linear-gradient(45deg, transparent 0 2px, rgba(127, 127, 127, 0.5) 2px 3px);
}

.lv-swap-slot {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 4px;
  border-radius: 5px;
  border: 1px solid transparent;
}

.lv-swap-slot.is-swap {
  border-color: rgb(var(--v-theme-warning));
  font-weight: 600;
}

.lv-swap-slot.is-free {
  opacity: 0.65;
}

.lv-swap-label {
  font-variant-numeric: tabular-nums;
}

.lv-swap-ok {
  color: rgb(var(--v-theme-success));
}

.lv-swap-note {
  font-style: italic;
}

.lv-swap-confirm {
  font-weight: 600;
}
</style>
