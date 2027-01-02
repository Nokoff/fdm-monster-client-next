<template>
  <v-menu
    v-if="plan?.printers.length || need?.filaments.length"
    :close-on-content-click="false"
    :attach="attach"
  >
    <template #activator="{ props: menu }">
      <v-btn
        v-bind="menu"
        size="small"
        variant="tonal"
        prepend-icon="swap_horiz"
        title="The spools to change today, and the filament the open orders need"
      >{{ swaps ? `Spools (${swaps})` : 'Spools' }}</v-btn>
    </template>
    <v-card class="ld-card">
      <template v-if="plan?.printers.length">
      <div class="ld-foot">Prints expected to start before {{ until }}, in the order that needs few spool changes.</div>
      <div
        v-if="spools.length"
        class="ld-spools"
      >
        <span>Get ready:</span>
        <span
          v-for="s in spools"
          :key="s.name"
          class="ld-chip"
        ><span
          class="ld-swatch"
          :style="{ background: s.color }"
        />{{ s.name }}{{ s.times > 1 ? ` ${s.times}×` : '' }}</span>
      </div>
      <div v-else>No spools to change.</div>
      <section
        v-for="d in plan.printers"
        :key="d.printerId"
      >
        <h3>{{ d.name }}</h3>
        <ol>
          <li
            v-for="p in d.prints"
            :key="p.ref"
          >
            <span class="ld-time">{{ p.estimated ? '~' : '' }}{{ dayTime(p.startsAt) }}</span>
            <div>
              <div>{{ p.ref }}</div>
              <div
                v-for="s in p.swaps"
                :key="s.slot"
                class="ld-chip"
              >
                <strong>{{ s.slot }}:</strong>
                <template v-if="s.out">
                  <span
                    class="ld-swatch"
                    :style="{ background: s.out.color }"
                  />{{ colourName(s.out) }} →
                </template>
                <template v-else>load</template>
                <span
                  class="ld-swatch"
                  :style="{ background: s.load.color }"
                />{{ colourName(s.load) }}
              </div>
              <div
                v-for="n in printNotes(p)"
                :key="n"
                class="ld-foot"
              >{{ n }}</div>
            </div>
          </li>
        </ol>
      </section>
      </template>
      <section v-if="need?.filaments.length">
        <h3>Filament for all open orders</h3>
        <table class="ld-need">
          <tbody>
            <tr
              v-for="f in need.filaments"
              :key="`${f.color}|${f.type}`"
            >
              <td>
                <span class="ld-chip"><span
                  class="ld-swatch"
                  :style="{ background: f.color }"
                />{{ colourName(f) }} {{ f.type }}</span>
              </td>
              <td class="ld-grams">{{ neededText(f) }}</td>
            </tr>
          </tbody>
        </table>
        <div class="ld-foot">{{ needNote(need) }}</div>
      </section>
    </v-card>
  </v-menu>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { FarmService, type DayPlan, type FilamentNeed } from '@/backend/farm.service'
import { colourName, neededText, needNote, printNotes, spoolsToFetch, swapCount } from './live-day'
import { clockTime } from './live-model'

defineProps<{ attach?: HTMLElement }>()

const REFRESH_MS = 60_000

const plan = ref<DayPlan>()
const need = ref<FilamentNeed>()
let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  void load()
  timer = setInterval(load, REFRESH_MS)
})
onBeforeUnmount(() => clearInterval(timer))

async function load() {
  // One that fails keeps what is there: the page itself says when the server is away
  await Promise.all([
    FarmService.getLiveDay().then((p) => (plan.value = p), () => undefined),
    FarmService.getLiveFilament().then((n) => (need.value = n), () => undefined)
  ])
}

const swaps = computed(() => (plan.value ? swapCount(plan.value) : 0))
const spools = computed(() => (plan.value ? spoolsToFetch(plan.value) : []))
const until = computed(() => dayTime(plan.value!.until))

/** With the weekday when it is not today */
function dayTime(iso: string) {
  const at = new Date(iso)
  const time = clockTime(at.getTime())
  return at.toDateString() === new Date().toDateString()
    ? time
    : `${at.toLocaleDateString([], { weekday: 'short' })} ${time}`
}
</script>

<style scoped>
.ld-card {
  width: min(460px, 94vw);
  max-height: min(70vh, 600px);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  font-size: 0.875rem;
}

.ld-card h3 {
  font-size: 0.875rem;
  font-weight: 600;
}

.ld-card ol {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 0;
  list-style: none;
}

.ld-card li {
  display: grid;
  grid-template-columns: 108px minmax(0, 1fr);
}

.ld-time {
  font-variant-numeric: tabular-nums;
  opacity: 0.7;
}

.ld-spools {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
}

.ld-chip {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

div.ld-chip {
  display: flex;
}

.ld-swatch {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  border: 1px solid rgba(127, 127, 127, 0.6);
}

.ld-need {
  width: 100%;
}

.ld-grams {
  text-align: right;
}

.ld-foot {
  font-size: 0.75rem;
  opacity: 0.7;
}
</style>
