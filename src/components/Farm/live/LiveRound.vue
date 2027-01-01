<template>
  <span
    v-if="round"
    class="lr-chip"
    :class="{ 'is-now': isNow }"
    :title="title"
  ><v-icon
    icon="directions_walk"
    size="small"
    aria-hidden="true"
  />{{ text }}</span>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { FarmService, type BestRound } from '@/backend/farm.service'
import { clockTime } from './live-model'

const REFRESH_MS = 60_000
/** As the server's message: near enough to go */
const LEAD_MS = 5 * 60_000

const round = ref<BestRound | null>(null)
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  void load()
  timer = setInterval(load, REFRESH_MS)
})
onBeforeUnmount(() => clearInterval(timer))

async function load() {
  try {
    round.value = (await FarmService.getLiveRound())?.round ?? null
  } catch {
    // A time that may have passed helps nobody
    round.value = null
  }
  now.value = Date.now()
}

const isNow = computed(() => !!round.value && Date.parse(round.value.at) - now.value <= LEAD_MS)
const text = computed(() => {
  const r = round.value
  return r ? `Best round: ${isNow.value ? 'now' : clockTime(Date.parse(r.at))} · ${r.printers.length} printers` : ''
})
const title = computed(() => {
  const r = round.value
  if (!r) return ''
  const names = (list: BestRound['printers']) => list.map((p) => `${p.name} (${clockTime(Date.parse(p.freeAt))})`).join(', ')
  const later = r.later.length ? ` Free later: ${names(r.later)}.` : ''
  return `If you go once today, this is when the printers stand still the least. Free by then, with a print to start: ${names(r.printers)}.${later}`
})
</script>

<style scoped>
.lr-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.8rem;
  white-space: nowrap;
  color: var(--lv-text-2);
}

.lr-chip.is-now {
  color: var(--lv-text-1, inherit);
  font-weight: 600;
}
</style>
