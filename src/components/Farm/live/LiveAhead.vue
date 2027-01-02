<template>
  <section>
    <h3 class="la-head">Coming 7 days</h3>
    <div
      v-if="failed"
      role="alert"
    >This could not be worked out. Close this and try again.</div>
    <div v-else-if="!ahead">Loading…</div>
    <template v-else>
      <div
        v-for="m in ahead.models"
        :key="m.printerModel ?? ''"
        class="la-model"
      >
        <strong>{{ m.printerModel ?? 'Printers without a model' }}</strong>
        <div>{{ roomText(m) }}</div>
        <div class="la-detail">{{ workText(m) }}</div>
      </div>
      <div
        v-if="ahead.unitsWithoutPrinter"
        class="la-warn"
      >{{ units(ahead.unitsWithoutPrinter) }} no working printer can take</div>
      <div class="la-detail">Counts units without a file as if it came now, and starts only in your working hours.</div>
    </template>

    <form
      v-if="printers.length"
      class="la-form"
      @submit.prevent="ask"
    >
      <h3 class="la-head">What if a printer is out?</h3>
      <div class="la-row">
        <select
          v-model="printerId"
          required
          aria-label="Printer"
        >
          <option
            v-for="p in printers"
            :key="p.printerId"
            :value="p.printerId"
          >{{ p.name }}</option>
        </select>
        for
        <select
          v-model="days"
          aria-label="Days"
        >
          <option
            v-for="d in 14"
            :key="d"
            :value="d"
          >{{ d }} day{{ d === 1 ? '' : 's' }}</option>
        </select>
        <button
          type="submit"
          :disabled="asking"
        >Work it out</button>
      </div>
      <label class="la-check"><input
        v-model="finishPrint"
        type="checkbox"
      > Its current print can finish first</label>
    </form>
    <div
      v-if="answer.length"
      role="status"
    >
      <div
        v-for="line in answer"
        :key="line"
      >{{ line }}</div>
    </div>
  </section>
</template>

<script setup lang="ts">
/** How much room the coming week has, and which orders a printer that is out would make late. Inside the Week menu. */
import { onMounted, ref, watch } from 'vue'
import { FarmService, type WeekAhead } from '@/backend/farm.service'
import { roomText, units, whatIfLines, workText } from './live-ahead'

withDefaults(defineProps<{ printers?: { printerId: number; name: string }[] }>(), { printers: () => [] })

const ahead = ref<WeekAhead>()
const failed = ref(false)
const printerId = ref<number>()
const days = ref(2)
const finishPrint = ref(false)
const asking = ref(false)
const answer = ref<string[]>([])

onMounted(async () => {
  try {
    ahead.value = await FarmService.getLiveAhead()
  } catch {
    failed.value = true
  }
})

// An answer stands only next to its own question
watch([printerId, days, finishPrint], () => (answer.value = []))

async function ask() {
  if (!printerId.value) return
  const question = [printerId.value, days.value, finishPrint.value] as const
  asking.value = true
  let lines: string[]
  try {
    lines = whatIfLines(await FarmService.getWhatIf(...question))
  } catch {
    lines = ['This could not be worked out. Try again.']
  }
  asking.value = false
  if (question.join() === [printerId.value, days.value, finishPrint.value].join()) answer.value = lines
}
</script>

<style scoped>
.la-head {
  margin: 0 0 6px;
  font-size: 0.875rem;
}

.la-model {
  margin-bottom: 8px;
}

.la-detail {
  font-size: 0.75rem;
  opacity: 0.7;
}

.la-warn {
  color: rgb(var(--v-theme-warning));
}

.la-form {
  margin-top: 14px;
}

.la-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.la-row select,
.la-row button {
  padding: 4px 8px;
  border: 1px solid rgba(127, 127, 127, 0.6);
  border-radius: 4px;
  color: inherit;
  background: rgb(var(--v-theme-surface));
}

.la-check {
  display: block;
  margin: 6px 0;
}
</style>
