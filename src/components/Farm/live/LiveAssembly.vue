<template>
  <v-menu
    v-if="list && (list.ready.length || list.bases.length)"
    :close-on-content-click="false"
    :attach="attach"
  >
    <template #activator="{ props: menu }">
      <v-btn
        v-bind="menu"
        size="small"
        variant="tonal"
        prepend-icon="handyman"
        title="Orders with everything printed, and the bases still to print"
      >{{ list.ready.length ? `Assembly (${list.ready.length})` : `Bases (${list.bases.length})` }}</v-btn>
    </template>
    <v-card class="la-card">
      <section v-if="list.ready.length">
        <h3>Ready for assembly</h3>
        <div class="la-sub">Every figurine and base is printed. An order leaves this list once the website has all its
          units at Completed.</div>
        <ol>
          <li
            v-for="o in list.ready"
            :key="o.orderNumber"
          >
            <div><strong>#{{ o.orderNumber }}</strong> {{ o.customerName }}<span class="la-sub">{{ about(o) }}</span></div>
            <div class="la-sub">
              <template
                v-for="(u, i) in o.units"
                :key="u.ref"
              >{{ i ? ', ' : '' }}<a
                v-if="u.operationsUrl"
                :href="u.operationsUrl"
                target="_blank"
                rel="noopener noreferrer"
              >{{ unitText(u) }}</a><template v-else>{{ unitText(u) }}</template></template>
            </div>
          </li>
        </ol>
      </section>
      <section v-if="list.bases.length">
        <h3>Bases to print</h3>
        <div class="la-sub">Their figurines are done. Name the file as shown, so the farm sees whose base it prints.</div>
        <ol>
          <li
            v-for="b in list.bases"
            :key="b.ref"
            class="la-base"
          >
            <div>
              <div><strong>{{ b.fileName }}</strong><span class="la-sub">{{ about(b) }}</span></div>
              <div
                v-if="b.engraving"
                class="la-sub"
              >{{ b.engraving }}</div>
              <div
                v-if="b.state !== 'to_print'"
                class="la-sub"
              >{{ b.state === 'printing' ? `Printing${printerName(b.printerId)}` : 'The last print failed' }}</div>
            </div>
            <v-btn
              v-if="b.state !== 'printing'"
              size="small"
              variant="text"
              :loading="saving === b.ref"
              title="For a base the farm did not see printing"
              @click="printed(b.ref)"
            >Mark printed</v-btn>
          </li>
        </ol>
      </section>
    </v-card>
  </v-menu>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { type Assembly, type AssemblyOrder, HeartfeltService } from '@/backend/heartfelt.service'
import { shipByText, shortUnit } from './live-model'

const props = defineProps<{ attach?: HTMLElement; printers: { printerId: number; name: string }[] }>()

const REFRESH_MS = 60_000

const list = ref<Assembly>()
const saving = ref<string | null>(null)
let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  void load()
  timer = setInterval(load, REFRESH_MS)
})
onBeforeUnmount(() => clearInterval(timer))

async function load() {
  try {
    list.value = await HeartfeltService.assembly()
  } catch {
    // Keeps what is there: the page itself says when the server is away
  }
}

async function printed(unitRef: string) {
  saving.value = unitRef
  try {
    await HeartfeltService.setBaseStatus(unitRef, 'printed')
    await load()
  } catch {
    // The request itself already told what went wrong
  } finally {
    saving.value = null
  }
}

function about(o: { shipBy: string | null; express: boolean }) {
  const shipBy = shipByText(o.shipBy, Date.now())?.text
  return [o.express && 'express', shipBy && `ship by ${shipBy}`].filter(Boolean).map((t) => ` · ${t}`).join('')
}

const unitText = (u: AssemblyOrder['units'][number]) => [shortUnit(u.ref), u.name].filter(Boolean).join(' ')

function printerName(id: number | null) {
  const name = props.printers.find((p) => p.printerId === id)?.name
  return name ? ` on ${name}` : ''
}
</script>

<style scoped>
.la-card {
  width: min(440px, 94vw);
  max-height: min(70vh, 600px);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 12px 14px;
  font-size: 0.875rem;
}

.la-card h3 {
  font-size: 0.875rem;
  font-weight: 600;
}

.la-card ol {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
  padding: 0;
  list-style: none;
}

.la-base {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.la-sub {
  font-size: 0.78rem;
  opacity: 0.75;
}
</style>
