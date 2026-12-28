<template>
  <v-container
    fluid
    class="pa-4"
  >
    <div class="d-flex align-center flex-wrap ga-2 mb-4">
      <div>
        <div class="text-h6 font-weight-bold">Farm control</div>
        <div class="text-caption text-medium-emphasis">
          A printer gets its next job automatically once auto-dispatch is on and you confirm the bed is clear.
        </div>
      </div>
      <v-spacer />
      <v-btn
        variant="tonal"
        prepend-icon="refresh"
        :loading="loading"
        @click="load"
      >
        Refresh
      </v-btn>
      <v-btn
        color="primary"
        prepend-icon="play_arrow"
        :loading="dispatching"
        @click="dispatchNow"
      >
        Dispatch now
      </v-btn>
    </div>

    <!-- Printers -->
    <v-row>
      <v-col
        v-for="printer in printers"
        :key="printer.printerId"
        cols="12"
        md="6"
        xl="4"
      >
        <v-card
          rounded="lg"
          variant="outlined"
          class="h-100"
        >
          <v-card-title class="d-flex align-center">
            <v-icon
              class="mr-2"
              :color="statusColor(printer)"
            >{{ statusIcon(printer) }}</v-icon>
            <span class="text-truncate">{{ printer.name }}</span>
            <v-spacer />
            <v-chip
              size="small"
              :color="statusColor(printer)"
              variant="tonal"
            >
              {{ statusLabel(printer) }}
            </v-chip>
          </v-card-title>

          <v-card-text>
            <v-alert
              :type="printer.bedClear ? 'success' : 'warning'"
              variant="tonal"
              density="compact"
              class="mb-3"
            >
              <div class="font-weight-medium">
                {{ printer.bedClear ? 'Bed is clear' : 'Bed needs clearing' }}
              </div>
              <div
                v-if="printer.bedStateReason"
                class="text-caption"
              >
                {{ printer.bedStateReason }}<span v-if="printer.bedStateChangedAt"> · {{ timeAgo(printer.bedStateChangedAt) }}</span>
              </div>
            </v-alert>

            <div class="d-flex flex-wrap ga-2 mb-3">
              <v-btn
                v-if="!printer.bedClear"
                color="success"
                prepend-icon="check_circle"
                :disabled="printer.busy"
                :loading="busyAction === `bed-${printer.printerId}`"
                @click="setBedClear(printer, true)"
              >
                Bed cleared
              </v-btn>
              <v-btn
                v-else
                variant="tonal"
                prepend-icon="block"
                :loading="busyAction === `bed-${printer.printerId}`"
                @click="setBedClear(printer, false)"
              >
                Mark not clear
              </v-btn>
            </div>

            <v-switch
              :model-value="printer.autoDispatch"
              color="primary"
              label="Auto-dispatch next job"
              density="compact"
              hide-details
              @update:model-value="(v) => updatePrinter(printer, { autoDispatch: !!v })"
            />

            <v-combobox
              :model-value="printer.printerModel ?? ''"
              :items="printerModelSuggestions"
              label="Accepts pool jobs sliced for"
              placeholder="e.g. Bambu Lab P1S"
              density="compact"
              variant="outlined"
              class="mt-3"
              hide-details="auto"
              hint="Matched against the printer model in the sliced file"
              persistent-hint
              @update:model-value="(v) => onModelInput(printer, v)"
            />

            <div class="d-flex align-start ga-2 mt-3">
              <v-text-field
                :model-value="printer.minColours ?? ''"
                type="number"
                min="1"
                max="64"
                label="Colours from"
                placeholder="any"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="(v) => onColoursInput(printer, 'minColours', v)"
              />
              <v-text-field
                :model-value="printer.maxColours ?? ''"
                type="number"
                min="1"
                max="64"
                label="to"
                placeholder="any"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="(v) => onColoursInput(printer, 'maxColours', v)"
              />
            </div>
            <div class="text-caption text-medium-emphasis mt-1">
              Prints using this many colours go to this printer, e.g. 1 to 1 for a single-colour P1S, 2 to 4 for a
              Snapmaker U1. Leave a box empty for no limit.
            </div>

            <div class="text-caption text-medium-emphasis mt-3">
              {{ printer.queuedJobs }} in own queue · {{ printer.matchingPoolJobs }} matching in pool
              <span v-if="printer.blockedReason && !printer.busy"> · {{ printer.blockedReason }}</span>
            </div>
          </v-card-text>
        </v-card>
      </v-col>
      <v-col
        v-if="!printers.length && !loading"
        cols="12"
      >
        <div class="text-center text-medium-emphasis py-8">No printers yet.</div>
      </v-col>
    </v-row>

    <!-- Pool -->
    <v-card
      rounded="lg"
      variant="outlined"
      class="mt-6"
    >
      <v-card-title class="d-flex align-center flex-wrap ga-2">
        <v-icon class="mr-2">inventory</v-icon>
        Farm pool
        <v-chip
          size="small"
          class="ml-2"
          variant="tonal"
        >{{ pool.length }}</v-chip>
        <v-spacer />
        <v-autocomplete
          v-model="selectedFile"
          :items="fileOptions"
          label="Add a stored file to the pool"
          density="compact"
          variant="outlined"
          hide-details
          clearable
          style="max-width: 360px; min-width: 240px"
        />
        <v-btn
          color="primary"
          prepend-icon="add"
          :disabled="!selectedFile"
          :loading="busyAction === 'add-file'"
          @click="addFile"
        >
          Add
        </v-btn>
      </v-card-title>
      <v-card-subtitle class="pb-2">
        Unassigned jobs. The first job sliced for a ready printer's model goes to that printer.
      </v-card-subtitle>
      <v-table density="comfortable">
        <thead>
          <tr>
            <th style="width: 48px">#</th>
            <th>File</th>
            <th>Sliced for</th>
            <th>Time</th>
            <th>Filament</th>
            <th>Cost</th>
            <th>Price</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(job, index) in pool"
            :key="job.id"
          >
            <td>{{ index + 1 }}</td>
            <td class="text-truncate" style="max-width: 280px">{{ job.fileName }}</td>
            <td>
              <v-chip
                v-if="job.printerModel"
                size="small"
                variant="tonal"
              >{{ job.printerModel }}</v-chip>
              <span
                v-else
                class="text-warning text-caption"
              >Unknown, never auto-dispatched</span>
            </td>
            <td>{{ formatDuration(job.estimatedTimeSeconds) }}</td>
            <td>{{ job.filamentGrams ? `${Math.round(job.filamentGrams)} g` : '–' }}</td>
            <td>{{ money(job.estimatedCost, job.currency) }}</td>
            <td class="font-weight-medium">{{ money(job.suggestedPrice, job.currency) }}</td>
            <td class="text-right text-no-wrap">
              <v-btn
                icon="arrow_upward"
                size="x-small"
                variant="text"
                :disabled="index === 0"
                @click="move(index, -1)"
              />
              <v-btn
                icon="arrow_downward"
                size="x-small"
                variant="text"
                :disabled="index === pool.length - 1"
                @click="move(index, 1)"
              />
              <v-btn
                icon="delete"
                size="x-small"
                variant="text"
                color="error"
                @click="remove(job)"
              />
            </td>
          </tr>
          <tr v-if="!pool.length">
            <td
              colspan="8"
              class="text-center text-medium-emphasis py-6"
            >
              The pool is empty. Upload files on the Files page, then add them here.
            </td>
          </tr>
        </tbody>
      </v-table>
    </v-card>
  </v-container>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { FarmPoolJob, FarmPrinterSettings, FarmPrinterStatus, FarmService } from '@/backend/farm.service'
import { printerModelSuggestions } from '@/shared/printer-types.constants'
import { FileMetadata, FileStorageService } from '@/backend/file-storage.service'
import { useSnackbar } from '@/shared/snackbar.composable'

const snackbar = useSnackbar()
const printers = ref<FarmPrinterStatus[]>([])
const pool = ref<FarmPoolJob[]>([])
const files = ref<FileMetadata[]>([])
const selectedFile = ref<string | null>(null)
const loading = ref(false)
const dispatching = ref(false)
const busyAction = ref<string | null>(null)
let refreshTimer: ReturnType<typeof setInterval> | undefined
/** Settings typed but not saved yet, by printer and field */
const pendingSaves = new Map<string, { timer: ReturnType<typeof setTimeout>; save: () => Promise<void> }>()
/** Order changes on their way to the server, one after the other */
let reordering: Promise<unknown> = Promise.resolve()
let reordersWaiting = 0


const fileOptions = computed(() =>
  files.value.map((f) => ({
    title: f.metadata?.printerModel ? `${displayName(f)} (${f.metadata.printerModel})` : displayName(f),
    value: f.fileStorageId
  }))
)

function statusLabel(p: FarmPrinterStatus) {
  if (p.busy) return 'Printing'
  if (!p.blockedReason) return 'Ready'
  if (!p.enabled) return 'Disabled'
  if (!p.connected) return 'Offline'
  if (!p.autoDispatch) return 'Manual'
  return 'Waiting'
}

function statusColor(p: FarmPrinterStatus) {
  if (p.busy) return 'info'
  if (!p.blockedReason) return 'success'
  if (!p.enabled) return 'grey'
  if (!p.connected) return 'error'
  return 'warning'
}

function statusIcon(p: FarmPrinterStatus) {
  if (p.busy) return 'print'
  if (!p.blockedReason) return 'check_circle'
  if (!p.enabled) return 'block'
  if (!p.connected) return 'cloud_off'
  return 'hourglass_empty'
}

function timeAgo(date: string) {
  const minutes = Math.round((Date.now() - new Date(date).getTime()) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} d ago`
}

/** Stored files are renamed to their storage id; show the name the user uploaded */
function displayName(f: FileMetadata) {
  return f.metadata?._originalFileName || f.fileName
}

function money(value: number | null, currency: string) {
  if (value === null || value === undefined) return '–'
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value)
  } catch {
    return `${currency} ${value.toFixed(2)}`
  }
}

function formatDuration(seconds: number | null) {
  if (!seconds) return '–'
  const total = Math.round(seconds / 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  return h ? `${h}h ${m}m` : `${m}m`
}

async function load() {
  loading.value = true
  try {
    const [p, j] = await Promise.all([FarmService.listPrinters(), FarmService.listPool()])
    printers.value = p
    // A list read while the order is being changed would put the rows back
    if (!reordersWaiting) pool.value = j
  } finally {
    loading.value = false
  }
}

async function loadFiles() {
  try {
    files.value = (await FileStorageService.listFiles()).files
  } catch {
    files.value = []
  }
}

async function setBedClear(printer: FarmPrinterStatus, clear: boolean) {
  busyAction.value = `bed-${printer.printerId}`
  try {
    await FarmService.setBedClear(printer.printerId, clear)
    await load()
  } finally {
    busyAction.value = null
  }
}

async function updatePrinter(
  printer: FarmPrinterStatus,
  settings: FarmPrinterSettings
) {
  try {
    await FarmService.updatePrinter(printer.printerId, settings)
  } catch {
    snackbar.error(`Could not save the settings of ${printer.name}`, 'Check that the colour range runs from low to high')
  }
  await load()
}

/** Saves a typed setting shortly after typing stops, or straight away when leaving the page */
function saveSoon(printer: FarmPrinterStatus, settings: FarmPrinterSettings, delay: number) {
  const key = `${printer.printerId}-${Object.keys(settings)[0]}`
  clearTimeout(pendingSaves.get(key)?.timer)
  const save = () => {
    pendingSaves.delete(key)
    return updatePrinter(printer, settings)
  }
  pendingSaves.set(key, { timer: setTimeout(save, delay), save })
}

/** Saves a colour range box shortly after typing stops; an empty box means no limit */
function onColoursInput(printer: FarmPrinterStatus, field: 'minColours' | 'maxColours', value: unknown) {
  const n = Number(value)
  const colours = value === '' || value === null || !Number.isFinite(n) || n < 1 ? null : Math.min(64, Math.round(n))
  saveSoon(printer, { [field]: colours }, 700)
}

function onModelInput(printer: FarmPrinterStatus, value: unknown) {
  const model = typeof value === 'string' ? value : ''
  saveSoon(printer, { printerModel: model || null }, 600)
}

async function dispatchNow() {
  dispatching.value = true
  try {
    const result = await FarmService.dispatchNow()
    snackbar.info(result.length ? `Sent ${result.length} job(s) to printers` : 'No printer was ready for a job')
    await load()
  } finally {
    dispatching.value = false
  }
}

async function addFile() {
  if (!selectedFile.value) return
  busyAction.value = 'add-file'
  try {
    await FarmService.addFileToPool(selectedFile.value)
    selectedFile.value = null
    await load()
  } finally {
    busyAction.value = null
  }
}

async function move(index: number, delta: number) {
  // Shown at once, so a second click moves the row from where it now is
  const jobs = [...pool.value]
  const [job] = jobs.splice(index, 1)
  jobs.splice(index + delta, 0, job)
  pool.value = jobs
  reordersWaiting++
  const save = reordering.then(() => FarmService.reorderPool(jobs.map((j) => j.id)))
  reordering = save.catch(() => undefined)
  try {
    await save
  } finally {
    reordersWaiting--
    if (!reordersWaiting) await load()
  }
}

async function remove(job: FarmPoolJob) {
  await FarmService.removeFromPool(job.id)
  await load()
}

onMounted(async () => {
  await Promise.all([load(), loadFiles()])
  refreshTimer = setInterval(load, 10000)
})

onUnmounted(() => {
  clearInterval(refreshTimer)
  pendingSaves.forEach(({ timer, save }) => {
    clearTimeout(timer)
    void save()
  })
})
</script>
