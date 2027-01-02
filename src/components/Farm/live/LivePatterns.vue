<template>
  <v-menu
    v-if="patterns.length || repairs.length || printers.length"
    :close-on-content-click="false"
    :attach="attach"
  >
    <template #activator="{ props: menu }">
      <v-btn
        v-bind="menu"
        size="small"
        variant="tonal"
        prepend-icon="history"
        title="Problems that came back in the last 14 days, and what was repaired"
      >{{ patterns.length ? `Keeps happening (${patterns.length})` : 'Repairs' }}</v-btn>
    </template>
    <v-card class="lp-card">
      <ul
        v-if="patterns.length"
        class="lp-list"
      >
        <li
          v-for="p in patterns"
          :key="p.id"
        >
          <div class="lp-title">{{ p.title }}</div>
          <div class="lp-detail">{{ p.detail }}</div>
          <div>{{ p.check }}</div>
          <v-btn
            v-if="target !== p.id"
            size="x-small"
            variant="tonal"
            prepend-icon="build"
            @click="start(p.id)"
          >I repaired it</v-btn>
          <form
            v-else
            class="lp-form"
            @submit.prevent="save"
          >
            <input
              v-model="fix"
              maxlength="300"
              required
              aria-label="What did you do?"
              placeholder="What did you do?"
            >
            <button
              type="submit"
              :disabled="saving"
            >Save</button>
          </form>
        </li>
      </ul>
      <div
        v-if="patterns.length"
        class="lp-foot"
      >From the last 14 days, costliest first. Something drops off after 5 days without it, or once you say it is repaired, until it comes back.</div>

      <h3 class="lp-head">Repairs</h3>
      <ul
        v-if="repairs.length"
        class="lp-list"
      >
        <li
          v-for="r in repairs"
          :key="r.id"
        >
          <div class="lp-title">{{ r.problem ?? r.printerName }}</div>
          <div>{{ day(r.doneAt) }}: {{ r.fix }}</div>
          <div
            v-if="r.outcomeText"
            :class="`lp-${r.outcome}`"
          >{{ r.outcomeText }}</div>
          <button
            type="button"
            class="lp-remove"
            :disabled="saving"
            @click="remove(r)"
          >Remove</button>
        </li>
      </ul>
      <form
        v-if="target === OTHER"
        class="lp-form"
        @submit.prevent="save"
      >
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
        <input
          v-model="fix"
          maxlength="300"
          required
          aria-label="What did you do?"
          placeholder="What did you do?"
        >
        <button
          type="submit"
          :disabled="saving"
        >Save</button>
      </form>
      <v-btn
        v-else-if="printers.length"
        size="x-small"
        variant="tonal"
        prepend-icon="add"
        @click="start(OTHER)"
      >Add other work on a printer</v-btn>
      <div
        v-if="problem"
        role="alert"
        class="lp-back"
      >{{ problem }}</div>
    </v-card>
  </v-menu>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { FarmService, type FarmPattern, type FarmRepair } from '@/backend/farm.service'

withDefaults(defineProps<{ attach?: HTMLElement; printers?: { printerId: number; name: string }[] }>(), {
  attach: undefined,
  printers: () => []
})

/** Two weeks of history hardly change in this time */
const REFRESH_MS = 5 * 60_000

/** Work that is not about one of the problems */
const OTHER = 'other'

const patterns = ref<FarmPattern[]>([])
const repairs = ref<FarmRepair[]>([])
/** The problem being marked as repaired */
const target = ref<string | null>(null)
const fix = ref('')
const printerId = ref<number>()
const saving = ref(false)
const problem = ref('')
let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  void load()
  timer = setInterval(load, REFRESH_MS)
})
onBeforeUnmount(() => clearInterval(timer))

async function load() {
  // One that fails keeps what is there: the page itself says when the server is away
  await Promise.all([
    FarmService.getLivePatterns().then((r) => (patterns.value = r?.patterns ?? []), () => undefined),
    FarmService.listRepairs().then((r) => (repairs.value = r?.repairs ?? []), () => undefined)
  ])
}

const day = (iso: string) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' })

function start(what: string) {
  target.value = what
  fix.value = ''
  problem.value = ''
}

async function change(what: () => Promise<unknown>) {
  saving.value = true
  problem.value = ''
  try {
    await what()
    target.value = null
    await load()
  } catch {
    problem.value = 'That could not be saved. Try again.'
  } finally {
    saving.value = false
  }
}

function save() {
  const text = fix.value.trim()
  const id = target.value
  if (!text || !id || (id === OTHER && !printerId.value)) return
  return change(() => FarmService.addRepair({ fix: text, ...(id === OTHER ? { printerId: printerId.value! } : { patternId: id }) }))
}

function remove(r: FarmRepair) {
  if (confirm(`Remove "${r.fix}" from the repairs?`)) return change(() => FarmService.deleteRepair(r.id))
}
</script>

<style scoped>
.lp-card {
  width: min(460px, 94vw);
  max-height: 80vh;
  overflow-y: auto;
  padding: 12px 14px;
}

.lp-head {
  margin: 14px 0 6px;
  font-size: 0.875rem;
}

.lp-form {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
  font-size: 0.875rem;
}

.lp-form input,
.lp-form select,
.lp-form button {
  padding: 4px 8px;
  border: 1px solid rgba(127, 127, 127, 0.6);
  border-radius: 4px;
  color: inherit;
  background: rgb(var(--v-theme-surface));
}

.lp-form input {
  flex: 1 1 180px;
}

.lp-remove {
  font-size: 0.75rem;
  text-decoration: underline;
  opacity: 0.7;
}

.lp-solved {
  color: rgb(var(--v-theme-success));
}

.lp-back {
  color: rgb(var(--v-theme-warning));
}

.lp-list {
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
