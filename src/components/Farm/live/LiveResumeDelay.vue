<template>
  <label class="lv-delay">
    <span>Wait</span>
    <input
      v-model="draft"
      type="number"
      min="0"
      :max="MAX_SECONDS"
      step="1"
      inputmode="numeric"
      :disabled="disabled"
      :aria-label="label"
      @change="commit"
      @keydown.enter="commit"
    />
    <span>seconds before resuming</span>
  </label>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'

/** How long one of the Live page's auto-resume switches waits before it acts */
const MAX_SECONDS = 600

const props = defineProps<{ seconds: number; disabled?: boolean; label: string }>()
const emit = defineEmits<{ change: [seconds: number] }>()

// Its own copy, so the page's polling does not overwrite a number being typed
const draft = ref<number | string>(props.seconds)
let sent = props.seconds
watch(
  () => props.seconds,
  (seconds) => {
    draft.value = seconds
    sent = seconds
  }
)

function commit() {
  const typed = draft.value === '' ? NaN : Number(draft.value)
  if (!Number.isFinite(typed)) {
    draft.value = sent
    return
  }
  const seconds = Math.min(MAX_SECONDS, Math.max(0, Math.round(typed)))
  draft.value = seconds
  // Enter fires both keydown and change
  if (seconds === sent) return
  sent = seconds
  emit('change', seconds)
}
</script>

<style scoped>
.lv-delay {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  font-size: 0.85rem;
}

.lv-delay input {
  width: 68px;
  padding: 3px 8px;
  border: 1px solid rgba(128, 128, 128, 0.5);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
}

.lv-delay input:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
}

.lv-delay input:disabled {
  opacity: 0.5;
}
</style>
