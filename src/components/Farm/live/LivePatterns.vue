<template>
  <v-menu
    v-if="patterns.length"
    :close-on-content-click="false"
    :attach="attach"
  >
    <template #activator="{ props: menu }">
      <v-btn
        v-bind="menu"
        size="small"
        variant="tonal"
        prepend-icon="history"
        title="Problems that came back in the last 14 days"
      >Keeps happening ({{ patterns.length }})</v-btn>
    </template>
    <v-card class="lp-card">
      <ul class="lp-list">
        <li
          v-for="p in patterns"
          :key="p.id"
        >
          <div class="lp-title">{{ p.title }}</div>
          <div class="lp-detail">{{ p.detail }}</div>
          <div>{{ p.check }}</div>
        </li>
      </ul>
      <div class="lp-foot">From the last 14 days, costliest first. Something drops off after 5 days without it.</div>
    </v-card>
  </v-menu>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { FarmService, type FarmPattern } from '@/backend/farm.service'

defineProps<{ attach?: HTMLElement }>()

/** Two weeks of history hardly change in this time */
const REFRESH_MS = 5 * 60_000

const patterns = ref<FarmPattern[]>([])
let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  void load()
  timer = setInterval(load, REFRESH_MS)
})
onBeforeUnmount(() => clearInterval(timer))

async function load() {
  try {
    patterns.value = (await FarmService.getLivePatterns())?.patterns ?? []
  } catch {
    // Keep what is there: the page itself says when the server is away
  }
}
</script>

<style scoped>
.lp-card {
  width: min(460px, 94vw);
  padding: 12px 14px;
}

.lp-list {
  max-height: min(60vh, 520px);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 0;
  list-style: none;
  font-size: 0.875rem;
  overflow-wrap: anywhere;
}

.lp-title {
  font-weight: 600;
}

.lp-detail,
.lp-foot {
  opacity: 0.7;
}

.lp-foot {
  margin-top: 12px;
  font-size: 0.75rem;
}
</style>
