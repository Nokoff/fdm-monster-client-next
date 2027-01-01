<template>
  <span
    v-if="countdown"
    class="lv-startby"
    :class="countdown.tone ? `is-toned tone-${countdown.tone}` : null"
    :title="countdown.title"
  ><v-icon
    size="13"
    aria-hidden="true"
  >{{ countdown.late ? 'alarm_off' : 'timer' }}</v-icon>{{ countdown.text }}</span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { startByCountdown } from './live-model'

const props = defineProps<{
  shipBy: string | null
  printSeconds: number | null
  printSecondsFrom: 'file' | 'average' | null
  printTimeFactor?: number | null
  now: number
}>()

const countdown = computed(() =>
  startByCountdown(props.shipBy, props.printSeconds, props.printSecondsFrom, props.now, props.printTimeFactor)
)
</script>

<style scoped>
.lv-startby {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  color: var(--lv-text-2);
  white-space: nowrap;
}

.lv-startby.is-toned {
  color: var(--lv-tone);
  font-weight: 600;
}
</style>
