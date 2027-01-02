<template>
  <main class="pa-page">
    <p
      v-if="!printer"
      role="status"
    >{{ problem || 'Loading…' }}</p>
    <template v-else>
      <header class="pa-head">
        <h1>{{ printer.name }}</h1>
        <LiveStatusBadge
          :label="style.label"
          :icon="style.icon"
          :tone="style.tone"
        />
      </header>

      <img
        v-if="picture"
        :src="picture"
        :alt="`${printer.name} camera`"
        class="pa-camera"
      >
      <p v-if="units">{{ units }}</p>
      <p v-if="progress">{{ progress }}</p>
      <div
        v-for="a in alerts"
        :key="a.id"
        class="pa-alert"
      >
        <strong>{{ a.title }}</strong>
        <div v-if="a.detail">{{ a.detail }}</div>
        <div v-if="a.action">{{ a.action }}</div>
      </div>

      <template v-if="canUse">
        <template v-if="printer.online && printer.state === 'paused'">
          <p>Resume only when what stopped it is solved.</p>
          <v-btn
            block
            size="x-large"
            color="success"
            prepend-icon="play_arrow"
            :loading="busy"
            @click="resume"
          >Resume</v-btn>
        </template>
        <template v-else-if="bedToClear && canClear">
          <p>Press this only when the bed is empty: the next print can start after it.</p>
          <v-btn
            block
            size="x-large"
            color="success"
            prepend-icon="check"
            :loading="busy"
            @click="setBed(true)"
          >Bed is clear</v-btn>
        </template>
        <p v-else-if="!cleared && printer.state !== 'printing'">Nothing to do here right now.</p>
        <v-btn
          v-if="cleared && !bedToClear"
          block
          variant="tonal"
          :loading="busy"
          @click="setBed(false)"
        >Undo: the bed is not clear</v-btn>
        <v-btn
          v-if="printer.online && (printer.state === 'printing' || printer.state === 'paused')"
          block
          size="x-large"
          color="error"
          variant="outlined"
          prepend-icon="stop"
          :loading="busy"
          @click="stop"
        >Stop the print</v-btn>
      </template>
      <p
        v-if="done"
        role="status"
      >{{ done }}</p>
      <p
        v-if="problem"
        role="alert"
        class="pa-problem"
      >{{ problem }}</p>
    </template>
    <v-btn
      to="/live"
      block
      variant="text"
    >Open Live</v-btn>
  </main>
</template>

<script setup lang="ts">
/** One printer on a phone, opened from a message: what it says and the one thing that can be done about it here. */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { FarmService, type LivePrinter } from '@/backend/farm.service'
import { PrintersService } from '@/backend/printers.service'
import { isProxiedCameraSource } from '@/models/camera-streams/camera-stream'
import { useCameraStills } from '@/shared/camera-stills.composable'
import { useGuestAccessStore } from '@/store/guest-access.store'
import LiveStatusBadge from './live/LiveStatusBadge.vue'
import { clockTime, displayStatus, needsBedCleared, STATUS_STYLES } from './live/live-model'

const REFRESH_MS = 5000

const route = useRoute()
const guestAccess = useGuestAccessStore()
const stills = useCameraStills({ refreshMs: 2000 })

const printer = ref<LivePrinter>()
const problem = ref('')
const done = ref('')
const busy = ref(false)
const cleared = ref(false)
let timer: ReturnType<typeof setInterval> | undefined

const printerId = computed(() => Number(route.params.id))
const canUse = computed(() => guestAccess.canUse('live'))
/** The server asks guests for the Farm page here */
const canClear = computed(() => guestAccess.canUse('farm'))
const status = computed(() => displayStatus(printer.value!))
const style = computed(() => STATUS_STYLES[status.value])
const bedToClear = computed(() => needsBedCleared(status.value))
const alerts = computed(() => printer.value?.alerts ?? [])
const units = computed(() => {
  const order = printer.value?.order ?? printer.value?.lastPrint?.order
  return order?.units.map((u) => u.ref).join(', ') || printer.value?.fileName || ''
})
const progress = computed(() => {
  const p = printer.value!
  if (!p.online || p.progress === null || (p.state !== 'printing' && p.state !== 'paused')) return ''
  const end = p.state === 'printing' && p.remainingSeconds ? `, done about ${clockTime(Date.now() + p.remainingSeconds * 1000)}` : ''
  const layer = p.layer ? `, layer ${p.layer}${p.totalLayers ? ` of ${p.totalLayers}` : ''}` : ''
  return `${Math.round(p.progress)}%${layer}${end}`
})
const picture = computed(() => {
  const camera = printer.value?.camera
  if (!camera) return ''
  return isProxiedCameraSource(camera.sourceType) ? (stills.frames.value[camera.id] ?? '') : (camera.streamURL ?? '')
})
const relayed = computed(() => {
  const camera = printer.value?.camera
  return camera && isProxiedCameraSource(camera.sourceType) ? camera.id : null
})
watch(relayed, (id) => stills.watchCameras(id === null ? [] : [id]))

onMounted(() => {
  void load()
  timer = setInterval(load, REFRESH_MS)
})
onBeforeUnmount(() => clearInterval(timer))
watch(printerId, () => {
  printer.value = undefined
  cleared.value = false
  done.value = ''
  void load()
})

async function load() {
  // What was just pressed is not on the printer yet
  if (busy.value) return
  const id = printerId.value
  try {
    const found = (await FarmService.listLive()).find((p) => p.printerId === id)
    if (id !== printerId.value || busy.value) return
    printer.value = found
    problem.value = found ? '' : 'This printer is not on the farm any more.'
  } catch {
    problem.value = 'The farm cannot be reached.'
  }
}

async function act(what: () => Promise<unknown>, said: string) {
  busy.value = true
  problem.value = done.value = ''
  let failed = ''
  try {
    await what()
    done.value = said
  } catch (error) {
    const reason = (error as { response?: { data?: { error?: string } } })?.response?.data?.error
    failed = `That did not work${reason ? `: ${reason}` : ''}.`
  }
  busy.value = false
  await load()
  if (failed) problem.value = failed
}

const resume = () => act(() => PrintersService.resumePrintJob(printerId.value), 'Told the printer to resume. This can take a minute.')

async function stop() {
  const asked = printer.value!
  if (!confirm(`Stop the print on ${asked.name}? It cannot be resumed.`)) return
  await act(async () => {
    // The question may have been open for a while: a late yes must not hit the next print
    const now = (await FarmService.listLive()).find((p) => p.printerId === asked.printerId)
    if (now?.fileName !== asked.fileName || (now.state !== 'printing' && now.state !== 'paused')) {
      throw { response: { data: { error: 'that print has already ended' } } }
    }
    await PrintersService.stopPrintJob(asked.printerId)
  }, 'Told the printer to stop. This can take a minute.')
}

async function setBed(clear: boolean) {
  await act(() => FarmService.setBedClear(printerId.value, clear), clear ? 'The bed is marked clear.' : 'The bed is marked not clear.')
  if (!problem.value) cleared.value = clear
}
</script>

<style scoped>
.pa-page {
  max-width: 480px;
  margin: 0 auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-wrap: anywhere;
}

.pa-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pa-head h1 {
  font-size: 1.5rem;
}

.pa-camera {
  width: 100%;
  border-radius: 8px;
}

.pa-alert {
  padding: 8px 12px;
  border-left: 3px solid rgb(var(--v-theme-warning));
  background: rgba(var(--v-theme-on-surface), 0.06);
}

.pa-problem {
  color: rgb(var(--v-theme-error));
}
</style>
