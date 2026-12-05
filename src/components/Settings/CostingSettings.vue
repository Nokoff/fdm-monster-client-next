<template>
  <v-card>
    <v-card-text>
      <SettingSection
        title="Costing"
        tooltip="Rates used to work out what a print costs and a suggested selling price. Shown in the Farm pool and in the quote calculator below."
        :usecols="false"
      >
        <v-progress-linear
          v-if="!settings"
          indeterminate
          color="primary"
        />
        <template v-else>
          <div class="text-subtitle-2 mb-2">Farm rates</div>
          <v-row dense>
            <v-col
              cols="12"
              sm="4"
              md="2"
            >
              <v-text-field
                v-model="settings.currency"
                label="Currency"
                variant="outlined"
                density="comfortable"
                :disabled="!isAdmin"
              />
            </v-col>
            <v-col
              v-for="field in rateFields"
              :key="field.key"
              cols="12"
              sm="6"
              md="4"
            >
              <v-text-field
                v-model.number="settings[field.key]"
                :label="field.label"
                :suffix="field.suffix?.replace('{c}', settings.currency)"
                :hint="field.hint"
                persistent-hint
                type="number"
                min="0"
                step="any"
                variant="outlined"
                density="comfortable"
                :disabled="!isAdmin"
              />
            </v-col>
          </v-row>
          <div class="d-flex mt-2">
            <v-spacer />
            <v-btn
              v-if="isAdmin"
              color="primary"
              :loading="saving"
              prepend-icon="save"
              @click="save"
            >
              Save rates
            </v-btn>
          </div>

          <!-- Per-printer overrides -->
          <v-divider class="my-4" />
          <div class="text-subtitle-2 mb-1">Per-printer rates</div>
          <div class="text-caption text-medium-emphasis mb-2">
            Leave a field empty to use the farm default. Typical average draw while printing: P1S ~110–150 W,
            Snapmaker U1 ~150–200 W.
          </div>
          <v-table density="compact">
            <thead>
              <tr>
                <th>Printer</th>
                <th>Power (W)</th>
                <th>Machine rate ({{ settings.currency }}/h)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in printerRates"
                :key="row.printerId"
              >
                <td>{{ row.name }}</td>
                <td style="max-width: 140px">
                  <v-text-field
                    v-model="row.powerWatts"
                    type="number"
                    min="0"
                    :placeholder="String(settings.defaultPrinterPowerWatts)"
                    density="compact"
                    variant="plain"
                    hide-details
                    :disabled="!isAdmin"
                  />
                </td>
                <td style="max-width: 160px">
                  <v-text-field
                    v-model="row.machineHourlyRate"
                    type="number"
                    min="0"
                    step="any"
                    :placeholder="String(settings.defaultMachineHourlyRate)"
                    density="compact"
                    variant="plain"
                    hide-details
                    :disabled="!isAdmin"
                  />
                </td>
                <td class="text-right">
                  <v-btn
                    v-if="isAdmin"
                    size="small"
                    variant="text"
                    color="primary"
                    @click="savePrinterRates(row)"
                  >
                    Save
                  </v-btn>
                </td>
              </tr>
            </tbody>
          </v-table>

          <!-- Quote calculator -->
          <v-divider class="my-4" />
          <div class="text-subtitle-2 mb-2">Quote calculator</div>
          <v-row dense>
            <v-col
              cols="6"
              md="3"
            >
              <v-text-field
                v-model.number="quote.filamentGrams"
                label="Filament"
                suffix="g"
                type="number"
                min="0"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col
              cols="3"
              md="2"
            >
              <v-text-field
                v-model.number="quote.hours"
                label="Hours"
                type="number"
                min="0"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col
              cols="3"
              md="2"
            >
              <v-text-field
                v-model.number="quote.minutes"
                label="Minutes"
                type="number"
                min="0"
                max="59"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col
              cols="4"
              md="2"
            >
              <v-text-field
                v-model.number="quote.quantity"
                label="Copies"
                type="number"
                min="1"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col
              cols="8"
              md="3"
            >
              <v-select
                v-model="quote.printerId"
                :items="printerOptions"
                label="Printer"
                clearable
                variant="outlined"
                density="comfortable"
              />
            </v-col>
          </v-row>

          <v-card
            v-if="breakdown"
            variant="tonal"
            color="primary"
            rounded="lg"
            class="pa-4"
          >
            <div class="d-flex flex-wrap align-end ga-6">
              <div>
                <div class="text-caption">Suggested price</div>
                <div class="text-h4 font-weight-bold">{{ money(breakdown.price) }}</div>
                <div
                  v-if="breakdown.quantity > 1"
                  class="text-caption"
                >{{ money(breakdown.unitPrice) }} each</div>
              </div>
              <div>
                <div class="text-caption">Cost</div>
                <div class="text-h6">{{ money(breakdown.totalCost) }}</div>
              </div>
              <div>
                <div class="text-caption">Profit</div>
                <div class="text-h6">{{ money(breakdown.profit) }}</div>
              </div>
            </div>
            <v-divider class="my-3" />
            <div class="d-flex flex-wrap ga-4 text-body-2">
              <span>Filament {{ money(breakdown.filament) }}</span>
              <span>Electricity {{ money(breakdown.electricity) }}</span>
              <span>Machine {{ money(breakdown.machine) }}</span>
              <span>Labour {{ money(breakdown.labour) }}</span>
              <span>Failure allowance {{ money(breakdown.failureAllowance) }}</span>
            </div>
          </v-card>
        </template>
      </SettingSection>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import SettingSection from '@/components/Settings/Shared/SettingSection.vue'
import { CostBreakdown, FarmCostSettings, FarmService } from '@/backend/farm.service'
import { useProfileStore } from '@/store/profile.store'
import { usePrinterStore } from '@/store/printer.store'
import { useSnackbar } from '@/shared/snackbar.composable'

type RateKey = Exclude<keyof FarmCostSettings, 'currency'>

const profileStore = useProfileStore()
const printerStore = usePrinterStore()
const snackbar = useSnackbar()
const isAdmin = computed(() => profileStore.isAdmin)

const settings = ref<FarmCostSettings | null>(null)
const saving = ref(false)
const breakdown = ref<CostBreakdown | null>(null)
const printerRates = ref<{ printerId: number; name: string; powerWatts: string; machineHourlyRate: string }[]>([])
const quote = reactive({ filamentGrams: 100, hours: 2, minutes: 0, quantity: 1, printerId: null as number | null })
let quoteTimer: ReturnType<typeof setTimeout> | undefined

const rateFields: { key: RateKey; label: string; suffix?: string; hint?: string }[] = [
  { key: 'filamentCostPerKg', label: 'Filament price', suffix: '{c}/kg', hint: 'Average spool price per kg' },
  { key: 'electricityCostPerKwh', label: 'Electricity', suffix: '{c}/kWh' },
  { key: 'labourCostPerPrint', label: 'Labour per print', suffix: '{c}', hint: 'Plate removal, cleanup, packing' },
  { key: 'failureMarkupPercent', label: 'Failure allowance', suffix: '%', hint: 'Covers failed prints and reprints' },
  { key: 'profitMarginPercent', label: 'Profit margin', suffix: '%' },
  { key: 'defaultPrinterPowerWatts', label: 'Default printer power', suffix: 'W' },
  { key: 'defaultMachineHourlyRate', label: 'Default machine rate', suffix: '{c}/h', hint: 'Depreciation + wear parts per print hour' }
]

const printerOptions = computed(() => printerStore.printers.map((p) => ({ title: p.name, value: p.id })))

function money(value: number) {
  const currency = settings.value?.currency || 'ZAR'
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value)
  } catch {
    return `${currency} ${value.toFixed(2)}`
  }
}

async function load() {
  settings.value = await FarmService.getCostSettings()
  printerRates.value = await Promise.all(
    printerStore.printers.map(async (p) => {
      const rates = await FarmService.getPrinterRates(p.id)
      const usesDefaultPower = rates.powerWatts === settings.value!.defaultPrinterPowerWatts
      const usesDefaultRate = rates.machineHourlyRate === settings.value!.defaultMachineHourlyRate
      return {
        printerId: p.id,
        name: p.name,
        powerWatts: usesDefaultPower ? '' : String(rates.powerWatts),
        machineHourlyRate: usesDefaultRate ? '' : String(rates.machineHourlyRate)
      }
    })
  )
  await runQuote()
}

async function save() {
  if (!settings.value) return
  saving.value = true
  try {
    settings.value = await FarmService.updateCostSettings(settings.value)
    snackbar.info('Costing rates saved')
    await runQuote()
  } finally {
    saving.value = false
  }
}

async function savePrinterRates(row: { printerId: number; name: string; powerWatts: string; machineHourlyRate: string }) {
  const parse = (v: string | number) => (v === '' || v === null || v === undefined ? null : Number(v))
  await FarmService.updatePrinterRates(row.printerId, {
    powerWatts: parse(row.powerWatts),
    machineHourlyRate: parse(row.machineHourlyRate)
  })
  snackbar.info(`Rates saved for ${row.name}`)
  await runQuote()
}

async function runQuote() {
  const seconds = (Number(quote.hours) || 0) * 3600 + (Number(quote.minutes) || 0) * 60
  breakdown.value = await FarmService.estimate({
    filamentGrams: Number(quote.filamentGrams) || 0,
    printSeconds: seconds,
    quantity: Math.max(1, Number(quote.quantity) || 1),
    printerId: quote.printerId
  })
}

watch(quote, () => {
  clearTimeout(quoteTimer)
  quoteTimer = setTimeout(runQuote, 300)
})

onMounted(async () => {
  await profileStore.getProfile().catch(() => undefined)
  if (!printerStore.printers.length) await printerStore.loadPrinters()
  await load()
})
</script>
