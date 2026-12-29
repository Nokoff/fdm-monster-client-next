<template>
  <v-menu
    :close-on-content-click="false"
    :attach="attach"
  >
    <template #activator="{ props: menu }">
      <v-btn
        v-bind="menu"
        size="small"
        variant="tonal"
        :color="prefs.enabled && blocked ? 'warning' : undefined"
        :prepend-icon="prefs.enabled && !blocked ? 'volume_up' : 'volume_off'"
        :title="title"
      >{{ prefs.enabled && blocked ? 'Turn on sound' : 'Sound' }}</v-btn>
    </template>
    <v-card
      class="lv-view-menu"
      min-width="320"
    >
      <v-switch
        v-model="prefs.enabled"
        label="Play and speak new alerts"
        v-bind="switchProps"
      />
      <div class="lv-menu-label">Volume</div>
      <v-slider
        v-model="prefs.volume"
        :min="0"
        :max="100"
        :step="5"
        :disabled="!prefs.enabled"
        density="compact"
        hide-details
        aria-label="Alert volume"
        @end="emit('test', 'finished')"
      />
      <div class="lv-menu-label">Announce</div>
      <div
        v-for="c in SOUND_CATEGORIES"
        :key="c.key"
        class="lv-sound-row"
      >
        <v-switch
          v-model="prefs.categories[c.key]"
          :label="c.label"
          :disabled="!prefs.enabled"
          v-bind="switchProps"
        />
        <v-btn
          icon="play_arrow"
          size="x-small"
          variant="text"
          :title="`Hear the ${c.label.toLowerCase()} announcement`"
          :aria-label="`Hear the ${c.label.toLowerCase()} announcement`"
          @click="emit('test', c.key)"
        />
      </div>
      <div class="lv-menu-label">Low utilisation alert, when work is waiting</div>
      <div class="d-flex ga-2">
        <v-select
          :model-value="alertSettings.lowUseBelow"
          :items="THRESHOLDS"
          label="Below"
          density="compact"
          variant="outlined"
          hide-details
          :menu-props="{ attach }"
          :disabled="!canChangeAlerts"
          @update:model-value="(lowUseBelow: number) => emit('alert-settings', { lowUseBelow })"
        />
        <v-select
          :model-value="alertSettings.lowUseMinutes"
          :items="MINUTES"
          label="For"
          :disabled="!canChangeAlerts || !alertSettings.lowUseBelow"
          density="compact"
          variant="outlined"
          hide-details
          :menu-props="{ attach }"
          @update:model-value="(lowUseMinutes: number) => emit('alert-settings', { lowUseMinutes })"
        />
      </div>
      <div class="lv-sound-note">Alerts sound and are spoken while this Live page is open. The sound settings are remembered in this browser; the low utilisation alert is the same for the whole farm.</div>
    </v-card>
  </v-menu>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { LiveAlertSettings } from '@/backend/farm.service'
import { SOUND_CATEGORIES, type SoundCategory, type SoundPrefs } from './alert-sounds'

const props = defineProps<{
  prefs: SoundPrefs
  alertSettings: LiveAlertSettings
  canChangeAlerts: boolean
  blocked: boolean
  /** False where the browser has no text-to-speech */
  supported: boolean
  /** Where the menu opens while the page is fullscreen */
  attach?: HTMLElement
}>()

const emit = defineEmits<{ test: [SoundCategory]; 'alert-settings': [Partial<LiveAlertSettings>] }>()

const THRESHOLDS = [
  { title: 'Off', value: 0 },
  ...[25, 40, 50, 60, 75, 90, 100].map((value) => ({ title: `${value}%`, value }))
]
const MINUTES = [1, 5, 10, 20, 30, 60].map((value) => ({ title: `${value} min`, value }))

const switchProps = { color: 'success', density: 'compact', hideDetails: true, inset: true } as const

const title = computed(() => {
  if (!props.supported) return 'This browser plays the tones but has no text-to-speech'
  if (!props.prefs.enabled) return 'Alert sounds are off'
  if (props.blocked) return 'The browser holds sound back until you click the page'
  return 'Alert sounds are on'
})
</script>

<style scoped>
.lv-view-menu {
  padding: 12px 14px;
}

.lv-menu-label {
  font-size: 0.75rem;
  opacity: 0.7;
  margin: 8px 0 4px;
}

.lv-sound-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.lv-sound-note {
  font-size: 0.75rem;
  opacity: 0.7;
  margin-top: 8px;
  max-width: 300px;
}
</style>
