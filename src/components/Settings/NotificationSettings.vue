<template>
  <v-card>
    <v-card-text>
      <SettingSection
        title="Notifications"
        tooltip="Send print started / finished / failed / cancelled messages to Telegram, ntfy or a webhook, or get a WhatsApp call. Messages come with a camera snapshot when the printer has a Bambu or Snapmaker camera."
        :usecols="false"
      >
        <v-alert
          v-if="profileLoaded && !isAdmin"
          color="warning"
          variant="tonal"
          density="compact"
        >
          <strong>Admin role required</strong> to manage notification channels.
        </v-alert>

        <template v-else-if="isAdmin">
          <div class="d-flex align-center mb-4">
            <div class="text-body-2 text-medium-emphasis">
              Messages go out when a print starts, finishes, fails or is cancelled on any printer.
            </div>
            <v-spacer />
            <v-btn
              color="primary"
              prepend-icon="add"
              :disabled="editorOpen"
              @click="startCreate"
            >
              Add channel
            </v-btn>
          </div>

          <v-text-field
            v-if="remindMinutes !== null"
            v-model.number="remindMinutes"
            type="number"
            min="0"
            max="1440"
            step="5"
            label="Remind me when a stopped printer still waits after (minutes)"
            hint="One more message, in your working hours, to the channels that have the reminder ticked. 0 = never."
            persistent-hint
            variant="outlined"
            density="comfortable"
            style="max-width: 480px"
            class="mb-4"
            :loading="savingRemind"
            :rules="[remindRule]"
            @change="saveRemind"
          />

          <!-- Editor -->
          <v-card
            v-if="editorOpen"
            variant="outlined"
            class="mb-4"
            rounded="lg"
          >
            <v-card-title class="text-subtitle-1 font-weight-bold">
              {{ form.id ? 'Edit channel' : 'New channel' }}
            </v-card-title>
            <v-card-text>
              <v-form
                ref="formRef"
                @submit.prevent="save"
              >
                <v-row dense>
                  <v-col
                    cols="12"
                    md="6"
                  >
                    <v-text-field
                      v-model="form.name"
                      label="Name"
                      placeholder="e.g. Farm phone"
                      variant="outlined"
                      density="comfortable"
                      :rules="[required]"
                    />
                  </v-col>
                  <v-col
                    cols="12"
                    md="6"
                  >
                    <v-select
                      v-model="form.type"
                      :items="typeOptions"
                      label="Type"
                      variant="outlined"
                      density="comfortable"
                      :disabled="!!form.id"
                      @update:model-value="typeChanged"
                    />
                  </v-col>
                </v-row>

                <template v-if="form.type === 'telegram'">
                  <v-alert
                    type="info"
                    variant="tonal"
                    density="compact"
                    class="mb-3"
                  >
                    <div class="text-caption">
                      Create a bot with <strong>@BotFather</strong>, send it a message, then get your chat id from
                      <code>https://api.telegram.org/bot&lt;token&gt;/getUpdates</code>.
                    </div>
                  </v-alert>
                  <v-row dense>
                    <v-col
                      cols="12"
                      md="7"
                    >
                      <v-text-field
                        v-model="form.config.botToken"
                        label="Bot token"
                        variant="outlined"
                        density="comfortable"
                        autocomplete="off"
                        :rules="[required]"
                      />
                    </v-col>
                    <v-col
                      cols="12"
                      md="5"
                    >
                      <v-text-field
                        v-model="form.config.chatId"
                        label="Chat id"
                        variant="outlined"
                        density="comfortable"
                        :rules="[required]"
                      />
                    </v-col>
                  </v-row>
                </template>

                <template v-else-if="form.type === 'ntfy'">
                  <v-alert
                    type="info"
                    variant="tonal"
                    density="compact"
                    class="mb-3"
                  >
                    <div class="text-caption">
                      Install the ntfy app and subscribe to the same topic. On the public ntfy.sh server, anyone who
                      knows the topic can read it, so pick a long random topic or use your own server with a token.
                    </div>
                  </v-alert>
                  <v-row dense>
                    <v-col
                      cols="12"
                      md="5"
                    >
                      <v-text-field
                        v-model="form.config.serverUrl"
                        label="Server URL"
                        placeholder="https://ntfy.sh"
                        variant="outlined"
                        density="comfortable"
                      />
                    </v-col>
                    <v-col
                      cols="12"
                      md="4"
                    >
                      <v-text-field
                        v-model="form.config.topic"
                        label="Topic"
                        variant="outlined"
                        density="comfortable"
                        :rules="[required, topicRule]"
                      >
                        <template #append-inner>
                          <v-btn
                            icon="casino"
                            size="x-small"
                            variant="text"
                            title="Generate a random topic"
                            @click="form.config.topic = randomTopic()"
                          />
                        </template>
                      </v-text-field>
                    </v-col>
                    <v-col
                      cols="12"
                      md="3"
                    >
                      <v-text-field
                        v-model="form.config.accessToken"
                        label="Access token (optional)"
                        variant="outlined"
                        density="comfortable"
                        autocomplete="off"
                      />
                    </v-col>
                  </v-row>
                </template>

                <template v-else-if="form.type === 'whatsapp'">
                  <v-alert
                    type="info"
                    variant="tonal"
                    density="compact"
                    class="mb-3"
                  >
                    <div class="text-caption">
                      An ElevenLabs agent phones you on WhatsApp and tells you what happened. It only calls during your
                      working hours, and at most once every 10 minutes. Keep another channel for the same events, so a
                      missed call is not lost. The setup steps are in <code>docs/whatsapp-calls.md</code>.
                    </div>
                  </v-alert>
                  <v-row dense>
                    <v-col
                      cols="12"
                      md="6"
                    >
                      <v-text-field
                        v-model="form.config.userNumber"
                        label="Your WhatsApp number"
                        variant="outlined"
                        density="comfortable"
                        placeholder="+27 82 000 0000"
                        :rules="[required, phoneRule]"
                      />
                    </v-col>
                    <v-col
                      cols="12"
                      md="6"
                    >
                      <v-text-field
                        v-model="form.config.maxCallsPerDay"
                        label="Most calls a day"
                        variant="outlined"
                        density="comfortable"
                        type="number"
                        min="1"
                        max="20"
                        :rules="[callsRule]"
                      />
                    </v-col>
                    <v-col
                      cols="12"
                      md="6"
                    >
                      <v-text-field
                        v-model="form.config.apiKey"
                        label="ElevenLabs API key"
                        variant="outlined"
                        density="comfortable"
                        autocomplete="off"
                        :rules="[required]"
                      />
                    </v-col>
                    <v-col
                      cols="12"
                      md="6"
                    >
                      <v-text-field
                        v-model="form.config.agentId"
                        label="Agent id"
                        variant="outlined"
                        density="comfortable"
                        placeholder="agent_..."
                        :rules="[required]"
                      />
                    </v-col>
                    <v-col
                      cols="12"
                      md="4"
                    >
                      <v-text-field
                        v-model="form.config.phoneNumberId"
                        label="Phone number id"
                        variant="outlined"
                        density="comfortable"
                        hint="Copy it from ElevenLabs"
                        :rules="[required, digitsRule]"
                      />
                    </v-col>
                    <v-col
                      cols="12"
                      md="5"
                    >
                      <v-text-field
                        v-model="form.config.templateName"
                        label="Call permission template"
                        variant="outlined"
                        density="comfortable"
                        hint="Asks if it may call you"
                        :rules="[required]"
                      />
                    </v-col>
                    <v-col
                      cols="12"
                      md="3"
                    >
                      <v-text-field
                        v-model="form.config.templateLanguage"
                        label="Template language"
                        variant="outlined"
                        density="comfortable"
                        placeholder="en"
                      />
                    </v-col>
                  </v-row>
                </template>

                <template v-else>
                  <v-row dense>
                    <v-col
                      cols="12"
                      md="8"
                    >
                      <v-text-field
                        v-model="form.config.url"
                        label="Webhook URL"
                        placeholder="https://example.com/hooks/printfarm"
                        variant="outlined"
                        density="comfortable"
                        :rules="[required]"
                      />
                    </v-col>
                    <v-col
                      cols="12"
                      md="4"
                    >
                      <v-text-field
                        v-model="form.config.secret"
                        label="Signing secret (optional)"
                        hint="Adds an X-Farm-Signature HMAC-SHA256 header"
                        variant="outlined"
                        density="comfortable"
                        autocomplete="off"
                      />
                    </v-col>
                  </v-row>
                </template>

                <v-text-field
                  v-if="form.type !== 'whatsapp'"
                  v-model="form.config.appUrl"
                  label="This app's address on your phone (optional)"
                  :placeholder="pageOrigin"
                  hint="Adds a button to each message that opens the printer in this app, to resume it or mark its bed clear"
                  variant="outlined"
                  density="comfortable"
                  :rules="[urlRule]"
                />

                <div class="text-subtitle-2 mt-2 mb-1">{{ form.type === 'whatsapp' ? 'Call when' : 'Send when' }}</div>
                <v-chip-group
                  v-model="form.events"
                  multiple
                  column
                  selected-class="text-primary"
                >
                  <v-chip
                    v-for="event in events"
                    :key="event"
                    :value="event"
                    filter
                    variant="outlined"
                  >
                    {{ eventLabel(event) }}
                  </v-chip>
                </v-chip-group>

                <div class="d-flex flex-wrap ga-4 mt-2">
                  <v-switch
                    v-if="form.type !== 'whatsapp'"
                    v-model="form.attachSnapshot"
                    color="primary"
                    label="Attach camera snapshot"
                    hide-details
                    density="compact"
                  />
                  <v-switch
                    v-model="form.enabled"
                    color="primary"
                    label="Enabled"
                    hide-details
                    density="compact"
                  />
                </div>
              </v-form>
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
                :disabled="!form.events.length"
                @click="save"
              >
                Save
              </v-btn>
            </v-card-actions>
          </v-card>

          <!-- Channel list -->
          <v-progress-linear
            v-if="loading"
            indeterminate
            color="primary"
          />
          <div
            v-else-if="!channels.length && !editorOpen"
            class="text-center text-medium-emphasis py-8"
          >
            <v-icon
              size="48"
              class="mb-2"
            >notifications_off</v-icon>
            <div>No notification channels yet.</div>
          </div>

          <v-list
            v-else
            lines="two"
            class="bg-transparent"
          >
            <v-list-item
              v-for="channel in channels"
              :key="channel.id"
              rounded="lg"
              class="mb-2 channel-item"
            >
              <template #prepend>
                <v-avatar
                  :color="channel.enabled ? 'primary' : 'grey'"
                  variant="tonal"
                >
                  <v-icon>{{ typeIcon(channel.type) }}</v-icon>
                </v-avatar>
              </template>
              <v-list-item-title class="font-weight-medium">
                {{ channel.name }}
                <v-chip
                  size="x-small"
                  class="ml-2"
                  variant="tonal"
                >{{ channel.type }}</v-chip>
                <v-chip
                  v-if="!channel.enabled"
                  size="x-small"
                  class="ml-1"
                  color="warning"
                  variant="tonal"
                >disabled</v-chip>
              </v-list-item-title>
              <v-list-item-subtitle>
                {{ channel.events.map(eventLabel).join(' · ') }}
                <span v-if="channel.attachSnapshot"> · with snapshot</span>
              </v-list-item-subtitle>
              <template #append>
                <v-btn
                  size="small"
                  variant="text"
                  color="primary"
                  :loading="testingId === channel.id"
                  prepend-icon="send"
                  @click="test(channel)"
                >
                  Test
                </v-btn>
                <v-btn
                  size="small"
                  variant="text"
                  icon="edit"
                  title="Edit"
                  :disabled="editorOpen"
                  @click="startEdit(channel)"
                />
                <v-btn
                  size="small"
                  variant="text"
                  icon="delete"
                  color="error"
                  title="Delete"
                  @click="remove(channel)"
                />
              </template>
            </v-list-item>
          </v-list>
        </template>
      </SettingSection>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import SettingSection from '@/components/Settings/Shared/SettingSection.vue'
import {
  NotificationChannelDto,
  NotificationChannelInput,
  NotificationChannelType,
  NotificationService
} from '@/backend/notification.service'
import { FarmService } from '@/backend/farm.service'
import { useProfileStore } from '@/store/profile.store'
import { useSnackbar } from '@/shared/snackbar.composable'

type Editing = NotificationChannelInput & { id?: number }

const profileStore = useProfileStore()
const snackbar = useSnackbar()

const channels = ref<NotificationChannelDto[]>([])
const events = ref<string[]>(['print.started', 'print.first_layers', 'print.completed', 'print.failed', 'print.cancelled', 'print.paused', 'printer.offline', 'orders.at_risk', 'orders.file_due', 'orders.reprint', 'orders.file_check', 'orders.printed_twice', 'orders.new', 'farm.reminder', 'farm.low_use', 'farm.silent_failure', 'farm.morning', 'farm.evening', 'farm.weekly', 'farm.round'])
const editorOpen = ref(false)
const form = ref<Editing>(emptyForm())
const formRef = ref()
const loading = ref(true)
const saving = ref(false)
const testingId = ref<number | null>(null)
const profileLoaded = ref(false)
const isAdmin = computed(() => profileStore.isAdmin)

const typeOptions = [
  { title: 'Telegram', value: 'telegram' },
  { title: 'ntfy (push to phone)', value: 'ntfy' },
  { title: 'Webhook (JSON)', value: 'webhook' },
  { title: 'WhatsApp call', value: 'whatsapp' }
]

/** Null until loaded */
const remindMinutes = ref<number | null>(null)
const savingRemind = ref(false)
const remindOk = (v: unknown) => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 1440
const remindRule = (v: unknown) => (v !== '' && remindOk(Number(v))) || '0 to 1440'

async function loadRemind() {
  remindMinutes.value = (await FarmService.getLiveAlerts()).settings.remindMinutes
}

async function saveRemind() {
  if (!remindOk(remindMinutes.value)) return
  savingRemind.value = true
  try {
    await FarmService.setLiveAlertSettings({ remindMinutes: remindMinutes.value! })
    snackbar.info('Reminder saved')
  } catch {
    snackbar.error('The reminder could not be saved')
    await loadRemind().catch(() => undefined)
  } finally {
    savingRemind.value = false
  }
}

const required = (v?: string) => !!v?.trim() || 'Required'
const topicRule = (v?: string) => /^[A-Za-z0-9_-]{1,64}$/.test(v ?? '') || 'Letters, digits, - and _ only'

const urlRule = (v?: string) => !v?.trim() || /^https?:\/\/[^\s/]+/i.test(v.trim()) || 'Start with http:// or https://'
const pageOrigin = window.location.origin

const digitsRule = (v?: string) => /^\d+$/.test(v?.trim() ?? '') || 'Digits only: the id, not the phone number'
const phoneRule = (v?: string) =>
  /^[1-9]\d{7,14}$/.test((v ?? '').replace(/[\s()+-]/g, '')) || 'Start with the country code, e.g. +27'
const callsRule = (v?: string | number) =>
  (Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 20) || '1 to 20'

function eventLabel(event: string) {
  return (
    {
      'print.started': 'Started',
      'print.first_layers': 'First layers: picture to check',
      'print.completed': 'Finished',
      'print.failed': 'Failed',
      'print.cancelled': 'Cancelled',
      'print.paused': 'Paused, waiting for someone',
      'printer.offline': 'Offline during a print',
      'orders.at_risk': 'Orders that will miss their ship-by date',
      'orders.file_due': 'Orders that need their print file soon',
      'orders.reprint': 'Plan to reprint a failed print',
      'orders.file_check': 'A print file does not look right',
      'orders.printed_twice': 'A unit is being printed twice',
      'orders.new': 'New order: can it make its date?',
      'farm.reminder': 'Reminder: a printer still waits',
      'farm.low_use': 'Printers idle while work waits',
      'farm.silent_failure': 'Stalled print, website link down or backup failed',
      'farm.morning': 'Morning summary',
      'farm.evening': 'Evening summary',
      'farm.weekly': 'Weekly report (Monday)',
      'farm.round': 'Best time for a round'
    } as Record<string, string>
  )[event] ?? event
}

function typeIcon(type: NotificationChannelType) {
  return { telegram: 'send', ntfy: 'notifications_active', webhook: 'webhook', whatsapp: 'phone_in_talk' }[type]
}

function randomTopic() {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return 'farm_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function emptyForm(): Editing {
  return {
    name: '',
    type: 'ntfy',
    enabled: true,
    config: { serverUrl: 'https://ntfy.sh', topic: randomTopic() },
    events: ['print.first_layers', 'print.completed', 'print.failed', 'print.cancelled', 'print.paused', 'printer.offline', 'orders.at_risk', 'orders.file_due', 'orders.reprint', 'orders.file_check', 'orders.printed_twice', 'orders.new', 'farm.reminder', 'farm.low_use', 'farm.silent_failure', 'farm.morning', 'farm.evening', 'farm.weekly', 'farm.round'],
    attachSnapshot: true
  }
}

/** A call interrupts, so a new call channel starts with only the urgent events */
function typeChanged(type: NotificationChannelType) {
  const { config, events, attachSnapshot } = emptyForm()
  const call = type === 'whatsapp'
  form.value.events = call ? ['print.paused', 'printer.offline', 'orders.at_risk'] : events
  form.value.attachSnapshot = !call && attachSnapshot
  form.value.config = call ? { maxCallsPerDay: '3', templateLanguage: 'en' } : type === 'ntfy' ? config : {}
}

function startCreate() {
  form.value = emptyForm()
  editorOpen.value = true
}

function startEdit(channel: NotificationChannelDto) {
  editorOpen.value = true
  form.value = {
    id: channel.id,
    name: channel.name,
    type: channel.type,
    enabled: channel.enabled,
    config: { ...channel.config },
    events: [...channel.events],
    attachSnapshot: channel.attachSnapshot
  }
}

async function load() {
  loading.value = true
  try {
    const [list, eventKeys] = await Promise.all([
      NotificationService.listChannels(),
      NotificationService.listEvents()
    ])
    channels.value = list
    events.value = eventKeys
  } finally {
    loading.value = false
  }
}

async function save() {
  if (!editorOpen.value) return
  const { valid } = (await formRef.value?.validate()) ?? { valid: true }
  if (!valid) return
  saving.value = true
  try {
    const { id, ...input } = form.value
    // Drop empty optional fields so server-side defaults apply
    input.config = Object.fromEntries(Object.entries(input.config).filter(([, v]) => v !== undefined && v !== ''))
    if (id) {
      await NotificationService.updateChannel(id, input)
    } else {
      await NotificationService.createChannel(input)
    }
    editorOpen.value = false
    await load()
    snackbar.info('Notification channel saved')
  } finally {
    saving.value = false
  }
}

async function test(channel: NotificationChannelDto) {
  testingId.value = channel.id
  try {
    const result = await NotificationService.testChannel(channel.id)
    if (result.ok) {
      snackbar.info(
        channel.type === 'whatsapp'
          ? 'Call requested. If WhatsApp asks for permission first, allow it.'
          : `Test sent via ${channel.name}`
      )
    } else {
      snackbar.error(`Test via ${channel.name} failed`, result.error)
    }
  } finally {
    testingId.value = null
  }
}

async function remove(channel: NotificationChannelDto) {
  if (!confirm(`Delete notification channel "${channel.name}"?`)) return
  await NotificationService.deleteChannel(channel.id)
  await load()
}

onMounted(async () => {
  try {
    await profileStore.getProfile()
  } finally {
    profileLoaded.value = true
  }
  if (profileStore.isAdmin) await Promise.all([load(), loadRemind().catch(() => undefined)])
  else loading.value = false
})
</script>

<style scoped>
.channel-item {
  border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
}

code {
  background: rgba(var(--v-theme-on-surface), 0.1);
  padding: 1px 4px;
  border-radius: 4px;
}
</style>
