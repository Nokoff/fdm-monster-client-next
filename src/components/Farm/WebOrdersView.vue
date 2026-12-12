<template>
  <v-container
    fluid
    class="pa-4"
  >
    <div class="d-flex align-center flex-wrap ga-2 mb-2">
      <div>
        <div class="text-h6 font-weight-bold">Website orders</div>
        <div class="text-caption text-medium-emphasis">
          Paid orders from Heartfelt Creations. Approved print files download automatically and are named after their
          unit reference, so prints are linked back to the order.
        </div>
      </div>
      <v-spacer />
      <v-btn-toggle
        v-model="filter"
        density="comfortable"
        variant="outlined"
        divided
      >
        <v-btn value="open">Open</v-btn>
        <v-btn value="all">All</v-btn>
      </v-btn-toggle>
      <v-btn
        color="primary"
        prepend-icon="sync"
        :loading="syncing"
        :disabled="!status?.configured"
        @click="syncNow"
      >
        Sync now
      </v-btn>
    </div>

    <v-alert
      v-if="status && !status.configured"
      type="info"
      variant="tonal"
      class="mb-3"
    >
      The website connection is not set up. Set <code>HEARTFELT_BASE_URL</code> and <code>HEARTFELT_API_KEY</code> in the
      server's environment (<code>.env</code> next to <code>docker-compose.yml</code>) and restart the server.
    </v-alert>
    <v-alert
      v-else-if="status?.lastError"
      type="warning"
      variant="tonal"
      class="mb-3"
    >
      Last sync failed: {{ status.lastError }}
    </v-alert>
    <v-alert
      v-if="missingFiles.length"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      {{ missingFiles.length }} unit(s) are ready for print on the website but have no print file:
      {{ missingFiles.map((u) => u.ref).join(', ') }}. Fix them on the website.
    </v-alert>
    <v-alert
      v-if="printFixUnits.length"
      type="info"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      {{ printFixUnits.length }} unit(s) are waiting for a print fix on the website and will not be printed until the
      artist uploads a fixed file: {{ printFixUnits.map((u) => u.ref).join(', ') }}.
    </v-alert>
    <v-alert
      v-if="status?.statusSync?.lastError && status.statusSync.pending"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      {{ status.statusSync.pending }} print status update(s) are waiting to reach the website and will be retried:
      {{ status.statusSync.lastError }}
    </v-alert>
    <div
      v-if="status?.configured"
      class="text-caption text-medium-emphasis mb-3"
    >
      {{ status.baseUrl }} · last sync {{ ago(status.lastSuccessAt) }} · {{ status.paletteSize }} palette colours
      <template v-if="status.statusSync">
        · print status to website
        {{ status.statusSync.enabled ? 'on' : 'off' }}<template v-if="status.statusSync.pending">, {{ status.statusSync.pending }} waiting</template><template v-if="status.statusSync.rejected">, {{ status.statusSync.rejected }} rejected</template>
      </template>
    </div>

    <v-row
      dense
      class="mb-2"
    >
      <v-col
        v-for="tile in summary"
        :key="tile.label"
        cols="6"
        md="3"
      >
        <v-card
          variant="tonal"
          rounded="lg"
          class="pa-3"
        >
          <div class="text-caption">{{ tile.label }}</div>
          <div class="text-h6 font-weight-bold">{{ tile.value }}</div>
        </v-card>
      </v-col>
    </v-row>

    <div
      v-if="!visibleOrders.length && !loading"
      class="text-medium-emphasis text-center pa-8"
    >
      {{ status?.configured ? 'No website orders yet.' : 'Nothing to show until the website is connected.' }}
    </div>

    <v-expansion-panels
      v-model="expanded"
      variant="accordion"
      multiple
    >
      <v-expansion-panel
        v-for="order in visibleOrders"
        :key="order.id"
        :value="order.id"
      >
        <v-expansion-panel-title>
          <div class="d-flex align-center flex-wrap ga-3 w-100">
            <span class="font-weight-bold">#{{ order.number }}</span>
            <span>{{ order.customerName }}</span>
            <v-chip
              v-if="order.status === 'cancelled'"
              size="small"
              color="error"
              variant="tonal"
            >cancelled</v-chip>
            <v-chip
              v-else-if="order.status === 'completed'"
              size="small"
              color="success"
              variant="tonal"
              title="Marked completed or shipped on the website"
            >completed</v-chip>
            <v-chip
              v-if="order.priority === 'express'"
              size="small"
              color="warning"
              variant="tonal"
            >express</v-chip>
            <span
              v-if="order.shipBy"
              class="text-caption"
              :class="isLate(order) ? 'text-error' : 'text-medium-emphasis'"
            >ship by {{ order.shipBy }}</span>
            <v-chip
              v-if="order.status === 'paid' && order.units.some(missingFile)"
              size="small"
              color="warning"
              variant="tonal"
              prepend-icon="warning"
            >print file missing</v-chip>
            <v-chip
              v-if="order.units.some((u) => !u.removed && u.stage === 'print_fix')"
              size="small"
              color="deep-orange"
              variant="tonal"
              prepend-icon="build"
            >print fix</v-chip>
            <v-chip
              v-if="order.units.some((u) => attention(u).length)"
              size="small"
              :color="order.units.some((u) => attention(u).some((w) => w.level === 'error')) ? 'error' : 'warning'"
              variant="tonal"
              prepend-icon="warning"
            >check prints</v-chip>
            <v-spacer />
            <span
              v-if="order.progress.ready"
              class="text-caption"
            >{{ order.progress.ready }} file(s) ready</span>
            <div style="width: 140px">
              <v-progress-linear
                :model-value="order.progress.units ? (order.progress.printed / order.progress.units) * 100 : 0"
                color="success"
                height="8"
                rounded
              />
              <div class="text-caption text-center">{{ order.progress.printed }}/{{ order.progress.units }} printed</div>
            </div>
          </div>
        </v-expansion-panel-title>
        <v-expansion-panel-text>
          <div
            v-if="order.notes"
            class="text-body-2 text-medium-emphasis mb-2"
          >{{ order.notes }}</div>
          <v-table density="compact">
            <thead>
              <tr>
                <th>Unit</th>
                <th>Item</th>
                <th>Stage</th>
                <th>Print file</th>
                <th>Colours</th>
                <th>Print</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="unit in order.units"
                :key="unit.ref"
                :class="{ 'text-disabled': unit.removed }"
              >
                <td class="text-no-wrap">
                  <div class="font-weight-medium">{{ unit.ref }}</div>
                  <div
                    v-if="unit.labelSeq"
                    class="text-caption text-medium-emphasis"
                  >label {{ order.number }} - {{ unit.labelSeq }}</div>
                </td>
                <td>
                  <div>{{ unit.itemName ?? unit.sku ?? '–' }}</div>
                  <div
                    v-if="personalisation(unit)"
                    class="text-caption text-medium-emphasis"
                  >{{ personalisation(unit) }}</div>
                  <div
                    v-if="unit.removed"
                    class="text-caption"
                  >removed from the order</div>
                </td>
                <td>
                  <v-chip
                    size="small"
                    :color="stageColor(unit.stage)"
                    variant="tonal"
                  >{{ stageLabel(unit.stage) }}</v-chip>
                  <div
                    v-if="unit.stage === 'print_fix'"
                    class="text-caption text-deep-orange"
                  >sent back to the artist: do not print</div>
                </td>
                <td>
                  <div v-if="unit.printFile">
                    <v-chip
                      size="small"
                      :color="fileStateColor(unit.fileState)"
                      variant="tonal"
                    >{{ fileStateLabel(unit.fileState) }}</v-chip>
                    <div class="text-caption text-medium-emphasis">
                      v{{ unit.printFile.version }}
                      <span v-if="!unit.printFile.approved"> · not customer-approved</span>
                      <span v-if="unit.fileVersion && unit.fileVersion !== unit.printFile.version">
                        · farm has v{{ unit.fileVersion }}</span>
                      <span v-if="unit.printFile.kind"> · {{ unit.printFile.kind }}</span>
                      <span v-if="unit.printerModel"> · {{ unit.printerModel }}</span>
                      <span v-if="unit.printFile.size_bytes"> · {{ mb(unit.printFile.size_bytes) }}</span>
                    </div>
                    <div
                      v-if="unit.fileError"
                      class="text-caption text-error"
                    >{{ unit.fileError }}</div>
                  </div>
                  <v-tooltip
                    v-else-if="missingFile(unit)"
                    location="top"
                    text="The website has this unit ready for print but sent no print file"
                  >
                    <template #activator="{ props: tip }">
                      <v-chip
                        v-bind="tip"
                        size="small"
                        color="warning"
                        variant="tonal"
                        prepend-icon="warning"
                      >Missing</v-chip>
                    </template>
                  </v-tooltip>
                  <span
                    v-else
                    class="text-medium-emphasis"
                  >–</span>
                </td>
                <td>
                  <div class="d-flex flex-wrap ga-1">
                    <v-tooltip
                      v-for="f in unit.filaments"
                      :key="f.slot"
                      location="top"
                    >
                      <template #activator="{ props: tip }">
                        <span
                          v-bind="tip"
                          class="swatch"
                          :style="{ background: f.color ?? 'transparent' }"
                        />
                      </template>
                      <span>
                        Slot {{ f.slot }}: {{ f.paletteName ?? f.color ?? 'unknown' }} {{ f.type ?? '' }}
                        <span v-if="f.grams"> · {{ f.grams }} g</span>
                      </span>
                    </v-tooltip>
                    <span
                      v-if="!unit.filaments.length && unit.colourCount"
                      class="text-caption text-medium-emphasis"
                    >{{ unit.colourCount }} colours</span>
                  </div>
                </td>
                <td>
                  <v-chip
                    v-if="unit.printStatus"
                    size="small"
                    :color="printColor(unit.printStatus)"
                    variant="tonal"
                  >{{ unit.printStatus }}</v-chip>
                  <div
                    v-if="unit.printerId && unit.printStatus"
                    class="text-caption text-medium-emphasis"
                  >{{ printerName(unit.printerId) }}</div>
                  <div
                    v-if="unit.jobStatus"
                    class="text-caption text-medium-emphasis"
                  >job {{ unit.jobStatus.toLowerCase() }}</div>
                  <v-tooltip
                    v-if="unit.websiteStatus"
                    location="top"
                    :text="websiteTitle(unit.websiteStatus)"
                  >
                    <template #activator="{ props: tip }">
                      <div
                        v-bind="tip"
                        class="text-caption"
                        :class="websiteClass(unit.websiteStatus)"
                      >website: {{ websiteLabel(unit.websiteStatus) }}</div>
                    </template>
                  </v-tooltip>
                  <div
                    v-for="w in unit.warnings"
                    :key="w.code"
                    class="text-caption d-flex align-start ga-1 warning-line"
                    :class="warningClass(w)"
                  >
                    <v-icon size="x-small">{{ w.level === 'info' ? 'info' : 'warning' }}</v-icon>
                    <span>
                      {{ w.message }}
                      <a
                        v-if="unit.operationsUrl && w.level !== 'info'"
                        :href="unit.operationsUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                      >Open in Operations</a>
                    </span>
                  </div>
                </td>
                <td class="text-right text-no-wrap">
                  <v-btn
                    v-if="unit.operationsUrl"
                    :href="unit.operationsUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    size="small"
                    variant="text"
                    prepend-icon="open_in_new"
                    title="Open this unit in Operations on the Heartfelt Creations website (needs a staff sign-in there)"
                  >Open in Operations</v-btn>
                  <v-btn
                    v-if="unit.fileState === 'ready'"
                    size="small"
                    variant="text"
                    prepend-icon="download"
                    :loading="saving === unit.ref"
                    title="Save the 3MF print file to this computer"
                    @click="saveFile(unit)"
                  >3MF</v-btn>
                  <template v-if="!unit.removed && order.status === 'paid'">
                    <v-btn
                      v-if="canDownload(unit)"
                      size="small"
                      variant="text"
                      :loading="busy[unit.ref]"
                      @click="download(unit)"
                    >{{ unit.fileState === 'error' ? 'Retry' : 'Download' }}</v-btn>
                    <v-btn
                      v-if="printable(unit)"
                      size="small"
                      variant="text"
                      @click="openSuggestions(order, unit)"
                    >Suggest</v-btn>
                    <v-chip
                      v-if="printable(unit) && unit.printFile?.kind === 'project'"
                      size="small"
                      color="amber"
                      variant="tonal"
                      title="Unsliced project: open it from Files, slice it for the suggested printer and upload the sliced file named after the unit reference"
                    >Needs slicing</v-chip>
                    <v-btn
                      v-else-if="printable(unit)"
                      size="small"
                      variant="tonal"
                      color="primary"
                      :disabled="jobActive(unit)"
                      :loading="busy[unit.ref]"
                      @click="queue(unit)"
                    >{{ jobActive(unit) ? 'Queued' : 'Queue' }}</v-btn>
                    <v-btn
                      v-if="canPrintEarly(unit)"
                      size="small"
                      variant="tonal"
                      color="warning"
                      prepend-icon="bolt"
                      title="Admins only: print before Ready to Print"
                      @click="askPrintEarly(unit)"
                    >Print early</v-btn>
                    <v-chip
                      v-else-if="unit.earlyPrint && jobActive(unit)"
                      size="small"
                      color="warning"
                      variant="tonal"
                      prepend-icon="bolt"
                      :title="`Early print by ${unit.earlyPrint.by}`"
                    >early print queued</v-chip>
                  </template>
                  <v-menu>
                    <template #activator="{ props: menu }">
                      <v-btn
                        v-bind="menu"
                        icon="more_vert"
                        size="small"
                        variant="text"
                      />
                    </template>
                    <v-list density="compact">
                      <v-list-item @click="setPrinted(unit, 'printed')">Mark printed</v-list-item>
                      <v-list-item @click="setPrinted(unit, 'failed')">Mark failed</v-list-item>
                      <v-list-item @click="setPrinted(unit, null)">Clear print status</v-list-item>
                    </v-list>
                  </v-menu>
                </td>
              </tr>
            </tbody>
          </v-table>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>

    <v-dialog
      v-model="suggestOpen"
      max-width="640"
    >
      <v-card v-if="suggestUnit">
        <v-card-title>Printers for {{ suggestUnit.ref }}</v-card-title>
        <v-card-subtitle>
          {{ suggestOrder?.customerName }} · {{ suggestUnit.itemName }}
          <span v-if="suggestUnit.printerModel"> · sliced for {{ suggestUnit.printerModel }}</span>
        </v-card-subtitle>
        <v-card-text>
          <v-progress-linear
            v-if="suggestLoading"
            indeterminate
          />
          <v-list v-else>
            <v-list-item
              v-for="(s, i) in suggestions"
              :key="s.printerId"
              :class="{ 'text-disabled': !s.suitable }"
            >
              <template #prepend>
                <v-icon :color="!s.suitable ? 'grey' : i === 0 ? 'success' : undefined">
                  {{ !s.suitable ? 'block' : i === 0 ? 'star' : 'print' }}
                </v-icon>
              </template>
              <v-list-item-title class="font-weight-medium">{{ s.name }}</v-list-item-title>
              <v-list-item-subtitle class="wrap">{{ s.reasons.join(' · ') }}</v-list-item-subtitle>
              <template #append>
                <div class="d-flex ga-1">
                  <span
                    v-for="m in s.missing"
                    :key="m.color"
                    class="swatch"
                    :style="{ background: m.color }"
                    :title="`Load ${m.paletteName ?? m.color}`"
                  />
                </div>
              </template>
            </v-list-item>
          </v-list>
          <div class="text-caption text-medium-emphasis mt-2">
            Queue sends the file to the farm pool. It is dispatched to the first free printer whose model (set on the
            Farm page) matches the file, once its bed is marked clear.
          </div>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="suggestOpen = false">Close</v-btn>
          <v-btn
            color="primary"
            variant="tonal"
            :disabled="jobActive(suggestUnit) || suggestUnit.printFile?.kind === 'project'"
            @click="queue(suggestUnit).then(() => (suggestOpen = false))"
          >Queue</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog
      v-model="earlyOpen"
      max-width="560"
    >
      <v-card v-if="earlyUnit">
        <v-card-title>Print {{ earlyUnit.ref }} early?</v-card-title>
        <v-card-text>
          <p class="mb-2">
            This unit is at <strong>{{ stageLabel(earlyUnit.stage) }}</strong>, not Ready to Print. Its file
            (<strong>v{{ earlyUnit.printFile?.version }}</strong>) will be added to the farm pool and printed on the next
            free matching printer.
          </p>
          <v-alert
            v-if="!earlyUnit.printFile?.approved"
            type="warning"
            variant="tonal"
            density="compact"
            class="mb-2"
          >
            The customer has <strong>not approved</strong> this file yet. If they ask for a change, this print is wasted.
          </v-alert>
          <v-alert
            v-else
            type="info"
            variant="tonal"
            density="compact"
            class="mb-2"
          >The customer has approved this file.</v-alert>
          <div class="text-caption text-medium-emphasis">
            Your name, the time, the stage and the file version are recorded, and the job is marked as an early print.
          </div>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="earlyOpen = false">Cancel</v-btn>
          <v-btn
            color="warning"
            variant="flat"
            :loading="busy[earlyUnit.ref]"
            @click="printEarly(earlyUnit)"
          >Print early</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import {
  HeartfeltFileState,
  HeartfeltWebsiteStatus,
  HeartfeltOrder,
  HeartfeltService,
  HeartfeltStatus,
  HeartfeltUnit,
  HeartfeltUnitWarning,
  PrinterSuggestion
} from '@/backend/heartfelt.service'
import { FarmService } from '@/backend/farm.service'
import { useSnackbar } from '@/shared/snackbar.composable'
import { useProfileStore } from '@/store/profile.store'

const snackbar = useSnackbar()
const profile = useProfileStore()
const orders = ref<HeartfeltOrder[]>([])
const status = ref<HeartfeltStatus | null>(null)
const printers = ref<Record<number, string>>({})
const loading = ref(false)
const syncing = ref(false)
const filter = ref<'open' | 'all'>('open')
const expanded = ref<string[]>([])
const busy = reactive<Record<string, boolean>>({})
const suggestOpen = ref(false)
const suggestLoading = ref(false)
const suggestions = ref<PrinterSuggestion[]>([])
const suggestUnit = ref<HeartfeltUnit | null>(null)
const suggestOrder = ref<HeartfeltOrder | null>(null)
let timer: ReturnType<typeof setInterval> | undefined

const STAGES: Record<string, [string, string]> = {
  awaiting_design: ['Awaiting design', 'grey'],
  design_in_progress: ['Design in progress', 'grey'],
  mesh_complete: ['Mesh done', 'blue-grey'],
  texture_complete: ['Texture done', 'blue-grey'],
  design_complete: ['Design done', 'blue-grey'],
  awaiting_approval: ['Awaiting approval', 'amber'],
  changes_requested: ['Changes requested', 'orange'],
  design_approved: ['Design approved', 'teal'],
  awaiting_print_approval: ['Print check', 'amber'],
  print_fix: ['Waiting for print fix', 'deep-orange'],
  ready_for_print: ['Ready for print', 'primary'],
  printing: ['Printing Figurine', 'info'],
  printing_base: ['Printing Base', 'indigo-lighten-2'],
  qa: ['QA', 'purple'],
  completed: ['Completed', 'success']
}
const stageLabel = (s: string) => STAGES[s]?.[0] ?? s
const stageColor = (s: string) => STAGES[s]?.[1] ?? 'grey'

const FILE_STATES: Record<HeartfeltFileState, [string, string]> = {
  none: ['No file', 'grey'],
  not_approved: ['Not approved', 'amber'],
  awaiting_checksum: ['Waiting for checksum', 'grey'],
  pending: ['Downloading soon', 'info'],
  ready: ['Downloaded', 'success'],
  stale: ['Newer version', 'warning'],
  error: ['Download failed', 'error'],
  print_fix: ['On hold: print fix', 'deep-orange']
}
const fileStateLabel = (s: HeartfeltFileState) => FILE_STATES[s][0]
const fileStateColor = (s: HeartfeltFileState) => FILE_STATES[s][1]
const websiteLabel = (w: HeartfeltWebsiteStatus) =>
  w.state === 'sent'
    ? `${w.status} ✓${w.stage ? ` (${stageLabel(w.stage)})` : ''}`
    : w.state === 'rejected'
      ? `${w.status} rejected`
      : `${w.status} sending…`
const websiteClass = (w: HeartfeltWebsiteStatus) =>
  w.state === 'rejected' ? 'text-error' : w.state === 'pending' ? 'text-warning' : 'text-medium-emphasis'
const websiteTitle = (w: HeartfeltWebsiteStatus) =>
  `"${w.status}" from ${new Date(w.at).toLocaleString()}` +
  (w.state === 'sent'
    ? w.ignored
      ? ` was accepted but not applied by the website (${w.ignored.replace(/_/g, ' ')})`
      : w.duplicate
        ? ' had already been applied by the website (duplicate)'
        : ' was accepted by the website'
    : w.state === 'rejected'
      ? ` was rejected by the website: ${w.error}`
      : ` is waiting to be sent${w.error ? ` (${w.error})` : ''}`)
const warningClass = (w: HeartfeltUnitWarning) =>
  w.level === 'error' ? 'text-error' : w.level === 'warning' ? 'text-warning' : 'text-medium-emphasis'
/** Warnings that need someone to look (not the informational early-print note) */
const attention = (u: HeartfeltUnit) => (u.removed ? [] : u.warnings.filter((w) => w.level !== 'info'))
const printColor = (s: string) => (s === 'printed' ? 'success' : s === 'failed' ? 'error' : 'info')

const isOpen = (o: HeartfeltOrder) => o.status === 'paid' && o.progress.printed < o.progress.units
const visibleOrders = computed(() => (filter.value === 'open' ? orders.value.filter(isOpen) : orders.value))
const summary = computed(() => {
  const open = orders.value.filter(isOpen)
  const units = open.flatMap((o) => o.units.filter((u) => !u.removed))
  return [
    { label: 'Open orders', value: open.length },
    { label: 'Ready to print', value: units.filter((u) => printable(u) && !u.printStatus).length },
    { label: 'Printing', value: units.filter((u) => u.printStatus === 'printing').length },
    { label: 'Waiting for print fix', value: units.filter((u) => u.stage === 'print_fix').length },
    { label: 'Waiting on design', value: units.filter((u) => !u.printFile && !missingFile(u)).length }
  ]
})

/** Ready for print on the website, yet no print file was sent (a website data issue) */
const missingFile = (u: HeartfeltUnit) =>
  !u.removed && !u.printFile && ['ready_for_print', 'printing'].includes(u.stage)
const printFixUnits = computed(() =>
  orders.value.filter((o) => o.status === 'paid').flatMap((o) => o.units.filter((u) => !u.removed && u.stage === 'print_fix'))
)
const missingFiles = computed(() =>
  orders.value.filter((o) => o.status === 'paid').flatMap((o) => o.units.filter(missingFile))
)

function personalisation(u: HeartfeltUnit) {
  const p = u.personalisation
  if (!p) return ''
  return Object.entries(p)
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
    .join(' · ')
}
const canDownload = (u: HeartfeltUnit) =>
  (!!u.printFile?.approved || u.stage === 'ready_for_print' || u.stage === 'printing') &&
  ['pending', 'stale', 'error'].includes(u.fileState)
/** Printable means stage, not file: only Ready to Print units with their current file downloaded */
const printable = (u: HeartfeltUnit) => u.stage === 'ready_for_print' && u.fileState === 'ready'
const EARLY_STAGES = ['design_approved', 'awaiting_print_approval']
const canPrintEarly = (u: HeartfeltUnit) =>
  profile.isAdmin &&
  EARLY_STAGES.includes(u.stage) &&
  !!u.printFile &&
  u.printFile.kind !== 'project' &&
  !jobActive(u)
const jobActive = (u: HeartfeltUnit) => !!u.jobStatus && ['QUEUED', 'PRINTING', 'PAUSED'].includes(u.jobStatus)
const printerName = (id: number) => printers.value[id] ?? `printer ${id}`
const mb = (b: number) => `${(b / 1024 / 1024).toFixed(1)} MB`
const isLate = (o: HeartfeltOrder) => !!o.shipBy && o.shipBy < new Date().toISOString().slice(0, 10) && isOpen(o)
function ago(iso: string | null) {
  if (!iso) return 'never'
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 90) return `${s}s ago`
  if (s < 5400) return `${Math.round(s / 60)} min ago`
  return new Date(iso).toLocaleString()
}

async function load() {
  loading.value = true
  try {
    const [s, o] = await Promise.all([HeartfeltService.status(), HeartfeltService.orders()])
    status.value = s
    orders.value = o
  } finally {
    loading.value = false
  }
}

async function loadPrinters() {
  try {
    const live = await FarmService.listLive()
    printers.value = Object.fromEntries(live.map((p) => [p.printerId, p.name]))
  } catch {
    printers.value = {}
  }
}

async function syncNow() {
  syncing.value = true
  try {
    const r = await HeartfeltService.sync()
    if (r.error) snackbar.error('Sync failed', r.error)
    else snackbar.info(`Synced: ${r.changed} order(s) changed, ${r.downloaded} file(s) downloaded`)
    await load()
  } finally {
    syncing.value = false
  }
}

async function withBusy(u: HeartfeltUnit, fn: () => Promise<unknown>, done: string) {
  busy[u.ref] = true
  try {
    await fn()
    snackbar.info(done)
    await load()
  } finally {
    busy[u.ref] = false
  }
}
/** Saves the unit's 3MF to this computer (the Download button above fetches it from the website to the farm) */
const saving = ref<string | null>(null)
async function saveFile(u: HeartfeltUnit) {
  saving.value = u.ref
  try {
    await HeartfeltService.downloadFile(u.ref)
  } catch {
    snackbar.error('Could not save the 3MF', `${u.ref} has no downloaded print file yet`)
  } finally {
    saving.value = null
  }
}
const download = (u: HeartfeltUnit) => withBusy(u, () => HeartfeltService.download(u.ref), `${u.ref} downloaded`)
const queue = (u: HeartfeltUnit) => withBusy(u, () => HeartfeltService.queue(u.ref), `${u.ref} added to the farm pool`)
const earlyOpen = ref(false)
const earlyUnit = ref<HeartfeltUnit | null>(null)
function askPrintEarly(u: HeartfeltUnit) {
  earlyUnit.value = u
  earlyOpen.value = true
}
const printEarly = (u: HeartfeltUnit) =>
  withBusy(u, () => HeartfeltService.printEarly(u.ref), `${u.ref} added to the farm pool as an early print`).then(
    () => (earlyOpen.value = false)
  )
const setPrinted = (u: HeartfeltUnit, s: 'printed' | 'failed' | null) =>
  withBusy(u, () => HeartfeltService.setPrintStatus(u.ref, s), `${u.ref} updated`)

async function openSuggestions(order: HeartfeltOrder, unit: HeartfeltUnit) {
  suggestOrder.value = order
  suggestUnit.value = unit
  suggestions.value = []
  suggestOpen.value = true
  suggestLoading.value = true
  try {
    suggestions.value = await HeartfeltService.suggestions(unit.ref)
  } finally {
    suggestLoading.value = false
  }
}

onMounted(async () => {
  await Promise.all([load(), loadPrinters()])
  timer = setInterval(load, 30_000)
})
onUnmounted(() => clearInterval(timer))
</script>

<style scoped>
.swatch {
  display: inline-block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1px solid rgba(128, 128, 128, 0.6);
}
.warning-line {
  max-width: 280px;
  white-space: normal;
}
.wrap {
  white-space: normal;
  -webkit-line-clamp: unset;
}
</style>
