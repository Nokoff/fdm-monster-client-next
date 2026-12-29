<template>
  <v-card>
    <v-card-text>
      <SettingSection
        title="Working hours"
        tooltip="The hours in which someone can clear a bed and start the next print."
        :usecols="false"
      >
        <p class="text-body-2 mb-4 wh-text">
          When can someone clear a bed and start a print? The farm uses this to work out which orders will miss their
          ship-by date, and sends no messages about late orders or idle printers outside these hours. The morning summary
          comes when they start, the evening summary an hour before they end. The same hours apply every day.
        </p>

        <v-alert
          v-if="loadFailed"
          color="error"
          variant="tonal"
          density="compact"
          class="mb-4"
        >
          Could not load the working hours.
          <v-btn
            size="small"
            variant="text"
            @click="load"
          >Try again</v-btn>
        </v-alert>

        <div
          v-else
          class="wh-row"
        >
          <v-select
            :model-value="hours?.from"
            :items="fromItems"
            :disabled="!hours || saving"
            label="From"
            density="compact"
            variant="outlined"
            hide-details
            class="wh-select"
            @update:model-value="(from: number) => save({ from })"
          />
          <v-select
            :model-value="hours?.to"
            :items="toItems"
            :disabled="!hours || saving"
            label="Until"
            density="compact"
            variant="outlined"
            hide-details
            class="wh-select"
            @update:model-value="(to: number) => save({ to })"
          />
        </div>
      </SettingSection>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { FarmService, type AttendedHours } from '@/backend/farm.service'
import { useSnackbar } from '@/shared/snackbar.composable'
import SettingSection from '@/components/Settings/Shared/SettingSection.vue'

const snackbar = useSnackbar()
const hours = ref<AttendedHours | null>(null)
const saving = ref(false)
const loadFailed = ref(false)

const item = (h: number) => ({ value: h, title: h === 24 ? '24:00 (midnight)' : `${String(h).padStart(2, '0')}:00` })
const range = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, i) => item(first + i))
// Only choices that keep the start before the end
const fromItems = computed(() => range(0, (hours.value?.to ?? 24) - 1))
const toItems = computed(() => range((hours.value?.from ?? 0) + 1, 24))

onMounted(load)

async function load() {
  loadFailed.value = false
  try {
    hours.value = await FarmService.attendedHours()
  } catch (e) {
    console.error(e)
    loadFailed.value = true
  }
}

async function save(change: Partial<AttendedHours>) {
  if (!hours.value) return
  saving.value = true
  try {
    hours.value = await FarmService.updateAttendedHours({ ...hours.value, ...change })
    snackbar.info('Working hours saved')
  } catch (e) {
    console.error(e)
    snackbar.error('Could not save the working hours')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.wh-text {
  max-width: 640px;
}

.wh-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.wh-select {
  flex: 0 1 200px;
  min-width: 160px;
}
</style>
