<template>
  <v-menu
    v-model="open"
    :close-on-content-click="false"
    :attach="attach"
  >
    <template #activator="{ props: menu }">
      <v-btn
        v-bind="menu"
        size="small"
        variant="tonal"
        prepend-icon="bar_chart"
        title="The coming 7 days, and this week so far next to last week"
      >Week</v-btn>
    </template>
    <v-card class="lw-card">
      <LiveAhead :printers="printers" />
      <h3 class="lw-head">This week so far</h3>
      <div
        v-if="failed"
        role="alert"
      >The figures could not be loaded. Close this and try again.</div>
      <div v-else-if="!weeks">Loading…</div>
      <template v-else>
        <table class="lw-table">
          <thead>
            <tr>
              <td />
              <th scope="col">This week</th>
              <th scope="col">Last week</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in rows"
              :key="r.label"
              :class="{ 'is-first-lost': r.firstLost }"
            >
              <th scope="row">
                {{ r.label }}
                <div
                  v-if="r.detail"
                  class="lw-detail"
                >{{ r.detail }}</div>
              </th>
              <td>{{ r.current }}</td>
              <td>{{ r.last }}</td>
            </tr>
          </tbody>
        </table>
        <div class="lw-foot">{{ foot }}</div>
      </template>
    </v-card>
  </v-menu>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { FarmService, type WeekFigures } from '@/backend/farm.service'
import LiveAhead from './LiveAhead.vue'
import { countedSince, weekRows } from './live-week'

defineProps<{ attach?: HTMLElement; printers?: { printerId: number; name: string }[] }>()

const open = ref(false)
const failed = ref(false)
const weeks = ref<{ current: WeekFigures; last: WeekFigures }>()

watch(open, async (isOpen) => {
  if (!isOpen) return
  failed.value = false
  try {
    weeks.value = await FarmService.getLiveWeek()
  } catch {
    failed.value = true
  }
})

const rows = computed(() => (weeks.value ? weekRows(weeks.value.current, weeks.value.last) : []))

const foot = computed(() => {
  const since = weeks.value && countedSince(weeks.value.current, weeks.value.last)
  const what = 'Lost hours are added up over all printers. Nights count only for faults, pauses and prints that went offline.'
  return since ? `${what} Counted from ${since}.` : what
})
</script>

<style scoped>
.lw-card {
  width: min(480px, 94vw);
  max-height: min(70vh, 600px);
  overflow-y: auto;
  padding: 12px 14px;
  font-size: 0.875rem;
}

.lw-head {
  margin: 16px 0 6px;
  font-size: 0.875rem;
}

.lw-table {
  width: 100%;
  border-collapse: collapse;
}

.lw-table th,
.lw-table td {
  padding: 5px 0 5px 12px;
  text-align: right;
  vertical-align: top;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

.lw-table tbody th {
  padding-left: 0;
  text-align: left;
}

.lw-table thead th {
  font-weight: 600;
  white-space: nowrap;
}

.is-first-lost th,
.is-first-lost td {
  border-top: 1px solid rgba(127, 127, 127, 0.35);
}

.lw-detail,
.lw-foot {
  font-size: 0.75rem;
  opacity: 0.7;
}

.lw-foot {
  margin-top: 10px;
}
</style>
