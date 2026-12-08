<template>
  <span
    class="lv-badge"
    :class="`tone-${tone}`"
  >
    <v-icon
      v-if="icon"
      size="14"
      aria-hidden="true"
    >{{ icon }}</v-icon>
    <span>{{ label }}</span>
  </span>
</template>

<script setup lang="ts">
import type { StatusStyle } from './live-model'

defineProps<{
  label: string
  tone: StatusStyle['tone']
  icon?: string
}>()
</script>

<style scoped>
.lv-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  white-space: nowrap;
  color: var(--lv-tone);
  background: color-mix(in srgb, var(--lv-tone) 14%, transparent);
  border: 1px solid color-mix(in srgb, var(--lv-tone) 28%, transparent);
}
</style>
