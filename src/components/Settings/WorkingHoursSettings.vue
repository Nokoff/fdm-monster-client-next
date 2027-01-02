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
          comes when they start, the evening summary an hour before they end.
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

        <template v-if="hours?.days">
          <h3 class="wh-head">Days of the week</h3>
          <div
            v-for="d in WEEKDAYS"
            :key="d.day"
            class="wh-row wh-day"
          >
            <span class="wh-name">{{ d.name }}</span>
            <v-select
              :model-value="kindOf(d.day)"
              :items="KINDS"
              :disabled="saving"
              :aria-label="`${d.name}: which hours`"
              density="compact"
              variant="outlined"
              hide-details
              class="wh-select"
              @update:model-value="(kind: DayKind) => setKind(d.day, kind)"
            />
            <template v-if="hours.days[d.day]">
              <v-select
                :model-value="hours.days[d.day]!.from"
                :items="range(0, hours.days[d.day]!.to - 1)"
                :disabled="saving"
                :aria-label="`${d.name}, from`"
                density="compact"
                variant="outlined"
                hide-details
                class="wh-select is-hour"
                @update:model-value="(from: number) => setDay(d.day, { ...hours!.days![d.day]!, from })"
              />
              <v-select
                :model-value="hours.days[d.day]!.to"
                :items="range(hours.days[d.day]!.from + 1, 24)"
                :disabled="saving"
                :aria-label="`${d.name}, until`"
                density="compact"
                variant="outlined"
                hide-details
                class="wh-select is-hour"
                @update:model-value="(to: number) => setDay(d.day, { ...hours!.days![d.day]!, to })"
              />
            </template>
          </div>

          <h3 class="wh-head">Days off</h3>
          <p class="text-body-2 mb-3 wh-text">
            Holidays and other dates nobody is there. An order that should ship on such a day has to leave on the
            working day before, and the farm warns with that in mind.
          </p>
          <div class="wh-row">
            <v-text-field
              v-model="newDay"
              type="date"
              :min="today"
              :disabled="saving"
              label="Date"
              density="compact"
              variant="outlined"
              hide-details
              class="wh-select"
              @keydown.enter="addDayOff"
            />
            <v-btn
              variant="tonal"
              prepend-icon="add"
              :disabled="saving || !newDay || newDay < today || daysOff.includes(newDay)"
              @click="addDayOff"
            >Add day off</v-btn>
          </div>
          <div class="wh-row mt-3">
            <v-chip
              v-for="day in daysOff"
              :key="day"
              closable
              :disabled="saving"
              :close-label="`Remove ${dayLabel(day)}`"
              @click:close="save({ daysOff: daysOff.filter((d) => d !== day) })"
            >{{ dayLabel(day) }}</v-chip>
          </div>
        </template>
      </SettingSection>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { FarmService, type AttendedHours, type DayHours } from '@/backend/farm.service'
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

type DayKind = 'usual' | 'other' | 'closed'
const KINDS: { value: DayKind; title: string }[] = [
  { value: 'usual', title: 'Usual hours' },
  { value: 'other', title: 'Other hours' },
  { value: 'closed', title: 'Nobody there' }
]
/** By the server's numbers: Sunday is 0 */
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((name, i) => ({
  name,
  day: String((i + 1) % 7)
}))

function kindOf(day: string): DayKind {
  const own = hours.value?.days?.[day]
  return own === undefined ? 'usual' : own ? 'other' : 'closed'
}

function setDay(day: string, own: DayHours | null | undefined) {
  const days = { ...hours.value!.days }
  if (own === undefined) delete days[day]
  else days[day] = own
  if (WEEKDAYS.every((d) => days[d.day] === null)) {
    snackbar.error('Keep at least one working day')
    return
  }
  void save({ days })
}

function setKind(day: string, kind: DayKind) {
  const { from, to } = hours.value!
  setDay(day, kind === 'usual' ? undefined : kind === 'closed' ? null : { from, to })
}

const daysOff = computed(() => hours.value?.daysOff ?? [])
const newDay = ref('')
const d = new Date()
const today = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
const dayLabel = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })

async function addDayOff() {
  if (!newDay.value || newDay.value < today || daysOff.value.includes(newDay.value)) return
  await save({ daysOff: [...daysOff.value, newDay.value] })
  newDay.value = ''
}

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

.wh-select.is-hour {
  flex-basis: 130px;
  min-width: 110px;
}

.wh-head {
  margin: 24px 0 10px;
  font-size: 1rem;
  font-weight: 600;
}

.wh-day {
  align-items: center;
  margin-bottom: 8px;
}

.wh-name {
  flex: 0 0 100px;
}
</style>
