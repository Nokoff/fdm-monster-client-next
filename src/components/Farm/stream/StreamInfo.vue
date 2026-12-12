<template>
  <div
    class="si"
    :class="{ 'is-big': big }"
  >
    <div class="si-top">
      <span class="si-name">{{ printer.name }}</span>
      <span
        class="si-state"
        :class="`tone-${state.tone}`"
      >{{ state.label }}</span>
    </div>

    <div
      v-if="what"
      class="si-what"
    >{{ what }}</div>

    <template v-if="active">
      <div
        v-if="prefs.showProgress && printer.progress !== null"
        class="si-progress"
      >
        <div class="si-bar">
          <div
            class="si-bar-fill"
            :style="{ width: `${Math.min(100, Math.max(0, printer.progress))}%` }"
          />
        </div>
        <span class="si-pct">{{ Math.floor(printer.progress) }}%</span>
      </div>

      <div class="si-facts">
        <span
          v-if="prefs.showTimeLeft && printer.remainingSeconds !== null"
          class="si-fact"
        >
          <b>{{ duration(printer.remainingSeconds) }}</b> left<template v-if="big"> · done at {{ eta(now, printer.remainingSeconds) }}</template>
        </span>
        <span
          v-if="prefs.showLayers && printer.layer !== null && printer.totalLayers"
          class="si-fact"
        >layer <b>{{ printer.layer }}</b> / {{ printer.totalLayers }}</span>
        <span
          v-for="t in temps"
          :key="t.name"
          class="si-fact"
        >{{ t.name }} <b>{{ t.value }}</b></span>
      </div>
    </template>

    <div
      v-if="prefs.showFilament && colours.length"
      class="si-colours"
    >
      <span
        v-for="(c, i) in colours"
        :key="i"
        class="si-swatch"
        :class="{ 'is-active': c.active }"
        :style="{ background: c.color }"
        :title="c.type ?? ''"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { LivePrinter } from '@/backend/farm.service'
import { cleanFileName, displayStatus, duration, eta, shownSlots } from '../live/live-model'
import type { StreamPrefs } from './stream-prefs'

const props = defineProps<{ printer: LivePrinter; prefs: StreamPrefs; now: number; big?: boolean }>()

/** Friendly words for viewers: no faults, no reasons, nothing that needs someone */
const state = computed(() => {
  switch (displayStatus(props.printer)) {
    case 'printing':
      return { label: 'Printing', tone: 'green' }
    case 'heating':
      return { label: 'Warming up', tone: 'blue' }
    case 'paused':
      return { label: 'Short break', tone: 'amber' }
    case 'complete':
      return { label: 'Finished!', tone: 'pink' }
    default:
      return { label: 'Waiting for the next print', tone: 'grey' }
  }
})

const active = computed(() => {
  const s = displayStatus(props.printer)
  return s === 'printing' || s === 'heating' || s === 'paused'
})

/** The product (never the customer, order or engraving), or the file name when that is switched on */
const what = computed(() => {
  const p = props.printer
  if (displayStatus(p) === 'idle') return ''
  const product = props.prefs.showProduct ? p.order?.units.find((u) => u.itemName)?.itemName : null
  if (product) return product
  if (props.prefs.showFileName && p.fileName) return cleanFileName(p.fileName)
  return ''
})

const colours = computed(() =>
  shownSlots(props.printer)
    .filter((f) => f.loaded && f.color)
    .map((f) => ({ color: f.color!, active: f.active || f.inNozzle, type: f.type }))
)

const temps = computed(() => {
  if (!props.prefs.showTemperatures) return []
  return props.printer.temperatures
    .filter((t) => t.current !== null && (t.target ?? 0) > 0)
    .slice(0, props.big ? 3 : 2)
    .map((t) => ({ name: t.name.replace(/^heater_/, '').replace(/_/g, ' '), value: `${Math.round(t.current!)}°` }))
})
</script>

<style scoped>
.si {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 18px;
  min-width: 0;
  flex: 1;
}

.si.is-big {
  padding: 22px 28px;
  gap: 12px;
}

.si-top {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.si-name {
  font-size: 24px;
  font-weight: 800;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.is-big .si-name {
  font-size: 38px;
}

.si-state {
  flex: none;
  padding: 3px 12px;
  border-radius: 999px;
  font-size: 16px;
  font-weight: 700;
}

.is-big .si-state {
  font-size: 22px;
  padding: 5px 16px;
}

.tone-green {
  background: rgba(6, 214, 160, 0.18);
  color: #06d6a0;
}

.tone-blue {
  background: rgba(76, 201, 240, 0.18);
  color: #4cc9f0;
}

.tone-amber {
  background: rgba(255, 209, 102, 0.18);
  color: #ffd166;
}

.tone-pink {
  background: rgba(255, 93, 143, 0.2);
  color: #ff5d8f;
}

.tone-grey {
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.7);
}

.si-what {
  font-size: 20px;
  opacity: 0.85;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.is-big .si-what {
  font-size: 28px;
}

.si-progress {
  display: flex;
  align-items: center;
  gap: 12px;
}

.si-bar {
  flex: 1;
  height: 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
}

.is-big .si-bar {
  height: 18px;
}

.si-bar-fill {
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #06d6a0, #4cc9f0);
  transition: width 1s ease;
}

.si-pct {
  font-size: 22px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  min-width: 56px;
  text-align: right;
}

.is-big .si-pct {
  font-size: 34px;
  min-width: 80px;
}

.si-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 18px;
  font-size: 17px;
  opacity: 0.85;
}

.is-big .si-facts {
  font-size: 24px;
}

.si-colours {
  display: flex;
  gap: 8px;
}

.si-swatch {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.25);
}

.is-big .si-swatch {
  width: 30px;
  height: 30px;
}

.si-swatch.is-active {
  border-color: #fff;
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.25);
}
</style>
