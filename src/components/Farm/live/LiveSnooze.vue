<template>
  <v-menu
    v-model="open"
    location="bottom end"
    :close-on-content-click="false"
  >
    <template #activator="{ props: menu }">
      <v-btn
        v-bind="menu"
        size="small"
        variant="tonal"
        prepend-icon="snooze"
        :loading="saving"
        title="Put this alert off on every screen, with why. It is not resolved: it comes back when the time is over."
      >Snooze</v-btn>
    </template>
    <v-card
      class="lv-sn"
      width="340"
    >
      <div class="lv-sn-title">Snooze on every screen</div>
      <div class="lv-sn-sub">No sound, no reminder and not in the summaries until then.</div>
      <v-text-field
        v-model="reason"
        label="Why?"
        density="compact"
        variant="outlined"
        maxlength="200"
        hide-details
        autofocus
      />
      <div class="lv-sn-chips">
        <v-chip
          v-for="r in REASONS"
          :key="r"
          size="small"
          @click="reason = r"
        >{{ r }}</v-chip>
      </div>
      <div class="lv-sn-sub">For how long?</div>
      <div class="lv-sn-times">
        <v-btn
          v-for="t in times"
          :key="t.value"
          size="small"
          variant="tonal"
          :disabled="!reason.trim() || saving"
          :title="reason.trim() ? undefined : 'Say why first'"
          @click="snooze(t.value)"
        >{{ t.title }}</v-btn>
      </div>
    </v-card>
  </v-menu>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LiveAlert, SnoozeFor } from '@/backend/farm.service'

const props = defineProps<{ alert: LiveAlert; saving?: boolean }>()
const emit = defineEmits<{ snooze: [length: SnoozeFor, reason: string] }>()

const REASONS = ['Waiting for a part', 'Waiting for filament', 'I do it later', 'Checked, it is fine']
const TIMES: { value: SnoozeFor; title: string }[] = [
  { value: 'hour', title: '1 hour' },
  { value: '4hours', title: '4 hours' },
  { value: 'opening', title: 'Next working day' },
  { value: 'week', title: '1 week' },
  { value: 'cleared', title: 'Until it clears' }
]

const open = ref(false)
const reason = ref('')
// A fault is never put off without an end
const times = computed(() => TIMES.filter((t) => t.value !== 'cleared' || props.alert.severity !== 'critical'))

function snooze(length: SnoozeFor) {
  emit('snooze', length, reason.value.trim())
  open.value = false
  reason.value = ''
}
</script>

<style scoped>
.lv-sn {
  padding: 12px 14px 14px;
}

.lv-sn-title {
  font-weight: 600;
}

.lv-sn-sub {
  margin: 2px 0 10px;
  font-size: 0.8rem;
  opacity: 0.75;
}

.lv-sn-chips,
.lv-sn-times {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.lv-sn-chips {
  margin: 10px 0 14px;
}
</style>
