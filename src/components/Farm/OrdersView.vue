<template>
  <v-container
    fluid
    class="pa-4"
  >
    <div class="d-flex align-center flex-wrap ga-2 mb-4">
      <div>
        <div class="text-h6 font-weight-bold">Orders</div>
        <div class="text-caption text-medium-emphasis">
          Queue an order to send one job per copy to the farm pool. Progress updates as copies finish.
        </div>
      </div>
      <v-spacer />
      <v-btn-toggle
        v-model="statusFilter"
        density="comfortable"
        variant="outlined"
        divided
      >
        <v-btn value="open">Open</v-btn>
        <v-btn value="all">All</v-btn>
      </v-btn-toggle>
      <v-btn
        variant="tonal"
        prepend-icon="download"
        @click="FarmOrderService.downloadCsv()"
      >
        CSV
      </v-btn>
      <v-btn
        color="primary"
        prepend-icon="add"
        @click="startCreate"
      >
        New order
      </v-btn>
    </div>

    <!-- Summary -->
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

    <!-- Orders -->
    <v-expansion-panels
      v-model="expanded"
      variant="accordion"
    >
      <v-expansion-panel
        v-for="order in visibleOrders"
        :key="order.id"
        :value="order.id"
      >
        <v-expansion-panel-title>
          <div class="d-flex align-center flex-wrap ga-3 w-100">
            <span class="font-weight-bold">{{ order.reference }}</span>
            <span>{{ order.customerName }}</span>
            <v-chip
              size="small"
              :color="statusColor(order.status)"
              variant="tonal"
            >{{ order.status }}</v-chip>
            <span
              v-if="order.dueDate"
              class="text-caption"
              :class="isOverdue(order) ? 'text-error' : 'text-medium-emphasis'"
            >due {{ order.dueDate }}</span>
            <v-spacer />
            <div
              v-if="order.progress.copies"
              style="width: 140px"
            >
              <v-progress-linear
                :model-value="(order.progress.completed / order.progress.copies) * 100"
                color="success"
                height="8"
                rounded
              />
              <div class="text-caption text-center">
                {{ order.progress.completed }}/{{ order.progress.copies }} printed
              </div>
            </div>
            <span class="font-weight-medium mr-2">{{ money(order.totalPrice, order.currency) }}</span>
          </div>
        </v-expansion-panel-title>
        <v-expansion-panel-text>
          <div
            v-if="order.customerContact || order.notes"
            class="text-body-2 mb-2"
          >
            <div v-if="order.customerContact"><v-icon size="small">contact_phone</v-icon> {{ order.customerContact }}</div>
            <div
              v-if="order.notes"
              class="text-medium-emphasis"
            >{{ order.notes }}</div>
          </div>
          <v-table density="compact">
            <thead>
              <tr>
                <th>File</th>
                <th>Printer</th>
                <th>Copies</th>
                <th>Progress</th>
                <th>Unit cost</th>
                <th>Unit price</th>
                <th>Line total</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in order.items"
                :key="item.id"
              >
                <td>{{ item.fileName }}</td>
                <td>{{ item.printerModel ?? '–' }}</td>
                <td>{{ item.quantity }}</td>
                <td>
                  <span v-if="item.progress.copies">
                    {{ item.progress.completed }} done
                    <span v-if="item.progress.printing">· {{ item.progress.printing }} printing</span>
                    <span
                      v-if="item.progress.failed"
                      class="text-error"
                    >· {{ item.progress.failed }} failed</span>
                  </span>
                  <span
                    v-else
                    class="text-medium-emphasis"
                  >not queued</span>
                </td>
                <td>{{ money(item.unitCost, order.currency) }}</td>
                <td>
                  {{ money(item.unitPrice, order.currency) }}
                  <v-icon
                    v-if="item.priceOverridden"
                    size="x-small"
                    title="Manual price"
                  >edit</v-icon>
                </td>
                <td class="font-weight-medium">{{ money(item.lineTotal, order.currency) }}</td>
              </tr>
            </tbody>
          </v-table>
          <div class="d-flex flex-wrap align-center ga-2 mt-3">
            <span class="text-caption text-medium-emphasis">
              Cost {{ money(order.totalCost, order.currency) }} · Profit
              {{ order.totalCost !== null && order.totalPrice !== null ? money(order.totalPrice - order.totalCost, order.currency) : '–' }}
            </span>
            <v-spacer />
            <v-btn
              v-if="order.status === 'draft'"
              color="primary"
              prepend-icon="playlist_add"
              @click="changeStatus(order, 'queued')"
            >
              Queue for printing
            </v-btn>
            <v-btn
              v-if="order.status === 'queued'"
              variant="tonal"
              prepend-icon="task_alt"
              @click="changeStatus(order, 'done')"
            >
              Mark done
            </v-btn>
            <v-btn
              v-if="order.status === 'done'"
              color="success"
              prepend-icon="local_shipping"
              @click="changeStatus(order, 'delivered')"
            >
              Delivered
            </v-btn>
            <v-btn
              v-if="['draft', 'queued', 'done', 'delivered'].includes(order.status)"
              variant="text"
              prepend-icon="edit"
              @click="startEdit(order)"
            >
              Edit
            </v-btn>
            <v-btn
              v-if="order.status === 'draft' || order.status === 'queued'"
              variant="text"
              color="warning"
              prepend-icon="cancel"
              @click="changeStatus(order, 'cancelled')"
            >
              Cancel
            </v-btn>
            <v-btn
              v-if="order.status === 'draft' || order.status === 'cancelled'"
              variant="text"
              color="error"
              prepend-icon="delete"
              @click="remove(order)"
            >
              Delete
            </v-btn>
          </div>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
    <div
      v-if="!visibleOrders.length && !loading"
      class="text-center text-medium-emphasis py-10"
    >
      <v-icon
        size="48"
        class="mb-2"
      >receipt_long</v-icon>
      <div>No {{ statusFilter === 'open' ? 'open ' : '' }}orders.</div>
    </div>

    <!-- Editor dialog -->
    <v-dialog
      v-model="editorOpen"
      max-width="760"
    >
      <v-card rounded="lg">
        <v-card-title>{{ form.id ? `Edit ${form.reference}` : 'New order' }}</v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col
              cols="12"
              md="6"
            >
              <v-text-field
                v-model="form.customerName"
                label="Customer"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col
              cols="12"
              md="6"
            >
              <v-text-field
                v-model="form.customerContact"
                label="Contact (phone / email)"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col
              cols="12"
              md="4"
            >
              <v-text-field
                v-model="form.dueDate"
                label="Due date"
                type="date"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col
              cols="12"
              md="8"
            >
              <v-text-field
                v-model="form.notes"
                label="Notes (colours, finishing, delivery)"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
          </v-row>

          <div class="text-subtitle-2 mb-2">Items</div>
          <v-alert
            v-if="itemsLocked"
            type="info"
            variant="tonal"
            density="compact"
            class="mb-2"
          >
            This order is already queued: files and copies are locked, but you can still change unit prices.
          </v-alert>
          <div
            v-for="(item, index) in form.items"
            :key="index"
            class="d-flex ga-2 align-center mb-2"
          >
            <v-autocomplete
              v-model="item.fileStorageId"
              :items="fileOptions"
              label="Sliced file"
              variant="outlined"
              density="compact"
              hide-details
              :disabled="itemsLocked"
              style="flex: 3"
            />
            <v-text-field
              v-model.number="item.quantity"
              label="Copies"
              type="number"
              min="1"
              variant="outlined"
              density="compact"
              hide-details
              :disabled="itemsLocked"
              style="flex: 1"
            />
            <v-text-field
              v-model="item.unitPrice"
              label="Unit price"
              placeholder="auto"
              type="number"
              min="0"
              step="any"
              variant="outlined"
              density="compact"
              hide-details
              style="flex: 1.2"
            />
            <v-btn
              icon="close"
              size="small"
              variant="text"
              :disabled="itemsLocked"
              @click="form.items.splice(index, 1)"
            />
          </div>
          <v-btn
            v-if="!itemsLocked"
            variant="text"
            prepend-icon="add"
            @click="form.items.push({ fileStorageId: '', quantity: 1, unitPrice: '' })"
          >
            Add item
          </v-btn>
          <div
            v-if="!files.length"
            class="text-caption text-warning mt-1"
          >
            No stored files yet. Upload sliced files on the Files page first.
          </div>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn
            variant="text"
            @click="editorOpen = false"
          >
            Cancel
          </v-btn>
          <v-btn
            color="primary"
            variant="elevated"
            :loading="saving"
            :disabled="!canSave"
            @click="save"
          >
            Save
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { FarmOrderService, OrderDto, OrderStatus } from '@/backend/farm-order.service'
import { FileMetadata, FileStorageService } from '@/backend/file-storage.service'
import { useSnackbar } from '@/shared/snackbar.composable'
import { localToday } from '@/shared/local-date'

interface FormItem {
  fileStorageId: string
  quantity: number
  unitPrice: string | number
}

interface OrderForm {
  id?: number
  reference?: string
  status?: OrderStatus
  customerName: string
  customerContact: string
  dueDate: string
  notes: string
  items: FormItem[]
}

const snackbar = useSnackbar()
const orders = ref<OrderDto[]>([])
const files = ref<FileMetadata[]>([])
const loading = ref(false)
const saving = ref(false)
const editorOpen = ref(false)
const expanded = ref<number[]>([])
const statusFilter = ref<'open' | 'all'>('open')
const form = ref<OrderForm>(emptyForm())
let refreshTimer: ReturnType<typeof setInterval> | undefined

const visibleOrders = computed(() =>
  statusFilter.value === 'all'
    ? orders.value
    : orders.value.filter((o) => ['draft', 'queued', 'done'].includes(o.status))
)

const summary = computed(() => {
  const open = orders.value.filter((o) => ['draft', 'queued', 'done'].includes(o.status))
  const currency = orders.value[0]?.currency ?? 'ZAR'
  const openValue = open.reduce((a, o) => a + (o.totalPrice ?? 0), 0)
  const copiesLeft = open.reduce((a, o) => a + (o.progress.copies - o.progress.completed), 0)
  const overdue = open.filter(isOverdue).length
  return [
    { label: 'Open orders', value: String(open.length) },
    { label: 'Open value', value: money(openValue, currency) },
    { label: 'Copies still to print', value: String(copiesLeft) },
    { label: 'Overdue', value: String(overdue) }
  ]
})

const fileOptions = computed(() =>
  files.value.map((f) => ({
    title: f.metadata?.printerModel ? `${displayName(f)} · ${f.metadata.printerModel}` : displayName(f),
    value: f.fileStorageId
  }))
)

const itemsLocked = computed(() => !!form.value.id && form.value.status !== 'draft')

const canSave = computed(
  () =>
    !!form.value.customerName.trim() &&
    form.value.items.length > 0 &&
    form.value.items.every((i) => i.fileStorageId && Number(i.quantity) >= 1)
)

function emptyForm(): OrderForm {
  return { customerName: '', customerContact: '', dueDate: '', notes: '', items: [{ fileStorageId: '', quantity: 1, unitPrice: '' }] }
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

function isOverdue(order: OrderDto) {
  return !!order.dueDate && ['draft', 'queued'].includes(order.status) && order.dueDate < localToday()
}

function statusColor(status: OrderStatus) {
  return { draft: 'grey', queued: 'info', done: 'success', delivered: 'primary', cancelled: 'error' }[status]
}

async function load() {
  loading.value = true
  try {
    orders.value = await FarmOrderService.list()
  } finally {
    loading.value = false
  }
}

function startCreate() {
  form.value = emptyForm()
  editorOpen.value = true
}

function startEdit(order: OrderDto) {
  form.value = {
    id: order.id,
    reference: order.reference,
    status: order.status,
    customerName: order.customerName,
    customerContact: order.customerContact ?? '',
    dueDate: order.dueDate ?? '',
    notes: order.notes ?? '',
    items: order.items.map((i) => ({
      fileStorageId: i.fileStorageId,
      quantity: i.quantity,
      unitPrice: i.priceOverridden && i.unitPrice !== null ? i.unitPrice : ''
    }))
  }
  editorOpen.value = true
}

async function save() {
  saving.value = true
  try {
    const input = {
      customerName: form.value.customerName.trim(),
      customerContact: form.value.customerContact.trim() || null,
      dueDate: form.value.dueDate || null,
      notes: form.value.notes.trim() || null,
      items: form.value.items.map((i) => ({
        fileStorageId: i.fileStorageId,
        quantity: Number(i.quantity),
        unitPrice: i.unitPrice === '' || i.unitPrice === null ? null : Number(i.unitPrice)
      }))
    }
    const saved = form.value.id
      ? await FarmOrderService.update(form.value.id, input)
      : await FarmOrderService.create(input)
    editorOpen.value = false
    expanded.value = [saved.id]
    await load()
    snackbar.info(`Order ${saved.reference} saved`)
  } finally {
    saving.value = false
  }
}

async function changeStatus(order: OrderDto, status: OrderStatus) {
  if (status === 'cancelled' && !confirm(`Cancel ${order.reference}? Copies that have not started are removed from the pool.`)) return
  await FarmOrderService.setStatus(order.id, status)
  await load()
}

async function remove(order: OrderDto) {
  if (!confirm(`Delete ${order.reference}? This cannot be undone.`)) return
  await FarmOrderService.remove(order.id)
  await load()
}

onMounted(async () => {
  await load()
  try {
    files.value = (await FileStorageService.listFiles()).files
  } catch {
    files.value = []
  }
  refreshTimer = setInterval(load, 15000)
})

onUnmounted(() => clearInterval(refreshTimer))
</script>
