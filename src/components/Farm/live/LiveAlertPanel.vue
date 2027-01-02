<template>
  <section
    class="lv-alerts"
    :class="{ 'is-calm': onlyInfo, 'is-classic': classic }"
    aria-label="Alerts"
  >
    <header class="lv-alerts-head">
      <template v-if="onlyInfo">
        <span class="lv-alerts-ok tone-green">
          <v-icon
            size="18"
            aria-hidden="true"
          >check_circle</v-icon>
          {{ classic ? 'No alerts: every printer is fine' : 'All printers operating normally' }}
        </span>
        <!-- Info (mostly "Finished") already shows on the cards: a quiet link, not a count of alerts -->
        <v-btn
          v-if="open.length && !wall"
          size="small"
          variant="text"
          :append-icon="expanded ? 'expand_less' : 'expand_more'"
          :aria-expanded="expanded"
          @click="expanded = !expanded"
        >{{ infoText }}</v-btn>
      </template>
      <template v-else>
        <span class="lv-alerts-title">{{ classic ? 'Alerts' : 'Attention required' }}</span>
        <span
          v-for="c in counts"
          :key="c.severity"
          class="lv-count"
          :class="`tone-${c.tone}`"
        >
          <v-icon
            size="15"
            aria-hidden="true"
          >{{ c.icon }}</v-icon>{{ c.n }} {{ c.label }}
        </span>
        <span
          v-if="acked.length"
          class="lv-count tone-grey"
        >{{ quietText }}</span>
      </template>
      <v-spacer />
      <v-btn
        v-if="!onlyInfo && (hiddenCount > 0 || expanded)"
        size="small"
        variant="text"
        :append-icon="expanded ? 'expand_less' : 'expand_more'"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >{{ expanded ? 'Show less' : `Show all (${hiddenCount} more)` }}</v-btn>
    </header>

    <ul
      v-if="shown.length"
      class="lv-alert-list"
    >
      <li
        v-for="a in shown"
        :key="a.id"
        class="lv-alert"
        :class="[`sev-${a.severity}`, { 'is-acked': quiet(a) }]"
      >
        <v-icon
          size="18"
          class="lv-alert-icon"
          :aria-label="SEVERITY[a.severity].label"
        >{{ SEVERITY[a.severity].icon }}</v-icon>
        <div class="lv-alert-body">
          <div class="lv-alert-line">
            <button
              v-if="a.printerId !== null"
              type="button"
              class="lv-alert-printer"
              :title="`Go to ${a.printerName}`"
              @click="emit('goto', a.printerId)"
            >{{ a.printerName }}</button>
            <span
              v-else
              class="lv-alert-printer"
            >{{ a.printerName }}</span>
            <span
              v-if="a.orderNumber"
              class="lv-alert-meta"
            >#{{ a.orderNumber }}<template v-if="a.unit"> {{ a.unit }}</template></span>
            <span class="lv-alert-title">{{ a.title }}</span>
            <span
              v-if="a.detail && a.detail !== a.title"
              class="lv-alert-detail"
              :class="{ 'is-long': a.printerId === null }"
              :title="a.detail"
            >{{ a.detail }}</span>
          </div>
          <div class="lv-alert-sub">
            <span>{{ a.action }}</span>
            <span
              v-if="firstSeen[a.id]"
              :title="a.since ? 'When it started' : 'When this screen first saw the alert'"
            > · {{ a.since ? 'since' : 'seen here since' }} {{ sinceText(firstSeen[a.id]) }}</span>
            <span v-if="a.snooze"> · snoozed {{ a.snooze.until ? `until ${sinceText(Date.parse(a.snooze.until))}` : 'until it clears' }}{{ a.snooze.by ? ` by ${a.snooze.by}` : '' }}: {{ a.snooze.reason }}</span>
            <span v-else-if="acks[a.id]"> · acknowledged {{ clockTime(acks[a.id]) }}</span>
          </div>
        </div>
        <div class="lv-alert-actions">
          <v-btn
            v-if="a.url"
            :href="a.url"
            target="_blank"
            rel="noopener noreferrer"
            size="small"
            variant="text"
            append-icon="open_in_new"
            title="Open this unit on the website's Operations page (needs a website sign-in)"
          >Operations</v-btn>
          <v-btn
            v-if="a.snooze && canSnooze"
            size="small"
            variant="text"
            :loading="snoozing === a.id"
            title="Show this alert again on every screen"
            @click="emit('unsnooze', a.id)"
          >End snooze</v-btn>
          <LiveSnooze
            v-else-if="a.snooze === null && canSnooze && !wall"
            :alert="a"
            :saving="snoozing === a.id"
            @snooze="(length, reason) => emit('snooze', a.id, length, reason)"
          />
          <v-btn
            v-if="a.severity !== 'critical' && !quiet(a)"
            size="small"
            variant="tonal"
            title="Quiet this alert on this screen. It is not resolved, and it comes back if it clears and happens again."
            @click="emit('ack', a.id)"
          >Acknowledge</v-btn>
          <v-btn
            v-else-if="acks[a.id] && !a.snooze"
            size="small"
            variant="text"
            @click="emit('unack', a.id)"
          >Undo</v-btn>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { SnoozeFor } from '@/backend/farm.service'
import LiveSnooze from './LiveSnooze.vue'
import { clockTime, eta, needsSomeoneNow, SEVERITY_RANK, type AlertSeverity, type LiveAlert, type StatusStyle } from './live-model'

/** "14:05", with the weekday when it started on another day */
const sinceText = (at: number) => eta(Date.now(), (at - Date.now()) / 1000)

const props = defineProps<{
  alerts: LiveAlert[]
  acks: Record<string, number>
  firstSeen: Record<string, number>
  /** Wall screen: only the alerts that need someone, nothing collapsible */
  wall?: boolean
  classic?: boolean
  /** People who may do things on Live, not only look */
  canSnooze?: boolean
  /** Id of the alert being snoozed or woken */
  snoozing?: string | null
}>()

const emit = defineEmits<{
  ack: [string]
  unack: [string]
  goto: [number]
  snooze: [id: string, length: SnoozeFor, reason: string]
  unsnooze: [id: string]
}>()

/** Acknowledged on this screen, or snoozed on all of them */
const quiet = (a: LiveAlert) => !!a.snooze || !!props.acks[a.id]

const SEVERITY: Record<AlertSeverity, { label: string; plural: string; icon: string; tone: StatusStyle['tone'] }> = {
  critical: { label: 'Critical', plural: 'critical', icon: 'error', tone: 'red' },
  warning: { label: 'Warning', plural: 'warnings', icon: 'warning', tone: 'amber' },
  info: { label: 'Info', plural: 'info', icon: 'info', tone: 'blue' }
}

const expanded = ref(false)

const sorted = computed(() =>
  [...props.alerts].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])
)
const open = computed(() => sorted.value.filter((a) => !quiet(a)))
const acked = computed(() => sorted.value.filter(quiet))
const quietText = computed(() => {
  const snoozed = acked.value.filter((a) => a.snooze).length
  const rest = acked.value.length - snoozed
  return [snoozed && `${snoozed} snoozed`, rest && `${rest} acknowledged`].filter(Boolean).join(', ')
})

const counts = computed(() =>
  (['critical', 'warning', 'info'] as AlertSeverity[])
    .map((s) => ({ severity: s, n: open.value.filter((a) => a.severity === s).length, ...SEVERITY[s] }))
    .filter((c) => c.n)
    .map((c) => ({ ...c, label: c.n === 1 && c.severity === 'warning' ? 'warning' : c.plural }))
)

const collapsed = computed(() => {
  const now = open.value.filter(needsSomeoneNow)
  if (!props.classic) return now
  return [...now, ...open.value.filter((a) => a.severity === 'warning' && !needsSomeoneNow(a)).slice(0, 3)]
})

const shown = computed(() => {
  if (props.wall) return open.value.filter((a) => a.severity !== 'info')
  return expanded.value ? [...open.value, ...acked.value] : collapsed.value
})
/** Nothing that needs someone: no warnings or critical alerts open, none acknowledged or snoozed */
const onlyInfo = computed(() => !acked.value.length && open.value.every((a) => a.severity === 'info'))
const infoText = computed(() => {
  const n = open.value.length
  const finished = open.value.every((a) => a.title === 'Finished')
  return `${n} ${finished ? 'finished' : 'info'}`
})
const hiddenCount = computed(() => open.value.length + acked.value.length - collapsed.value.length)
</script>

<style scoped>
.lv-alerts {
  border: 1px solid var(--lv-border);
  border-radius: 10px;
  background: var(--lv-surface);
}

.lv-alerts.is-calm {
  border-color: transparent;
  background: transparent;
}

.lv-alerts.is-calm .lv-alerts-head {
  min-height: 32px;
  padding: 0 4px;
}

.lv-alerts-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 12px;
  min-height: 36px;
  padding: 0 8px 0 12px;
}

.is-classic:not(.is-calm) .lv-alerts-head {
  min-height: 40px;
  padding: 4px 8px 4px 14px;
}

.lv-alerts-title {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--lv-text-2);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.lv-alerts-ok {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 0.85rem;
  color: var(--lv-text-2);
}

.lv-alerts-ok .v-icon {
  color: var(--lv-tone);
}

.lv-count {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--lv-tone);
}

.lv-alert-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--lv-border);
}

.lv-alert {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 8px 8px 12px;
  border-left: 3px solid var(--sev);
}

.lv-alert + .lv-alert {
  border-top: 1px solid var(--lv-border);
}

.sev-critical {
  --sev: var(--lv-red);
  background: color-mix(in srgb, var(--lv-red) 8%, transparent);
}

.sev-warning {
  --sev: var(--lv-amber);
}

.sev-info {
  --sev: var(--lv-blue);
}

.lv-alert.is-acked {
  --sev: var(--lv-text-3);
  opacity: 0.65;
}

.lv-alert-icon {
  color: var(--sev);
  margin-top: 1px;
}

.lv-alert-body {
  flex: 1;
  min-width: 0;
}

.lv-alert-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 8px;
  font-size: 0.875rem;
}

.lv-alert-printer {
  font-weight: 700;
  color: var(--lv-text);
  background: none;
  border: 0;
  padding: 0;
  font: inherit;
  font-weight: 700;
}

button.lv-alert-printer {
  cursor: pointer;
  text-decoration: underline;
  text-decoration-color: var(--lv-border-strong);
  text-underline-offset: 3px;
}

.lv-alert-meta {
  color: var(--lv-text-2);
  font-variant-numeric: tabular-nums;
}

.lv-alert-title {
  font-weight: 600;
  color: var(--sev);
}

.lv-alert.is-acked .lv-alert-title {
  color: var(--lv-text-2);
}

.lv-alert-detail {
  color: var(--lv-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

.lv-alert-detail.is-long {
  white-space: normal;
}

.lv-alert-sub {
  font-size: 0.75rem;
  color: var(--lv-text-2);
  margin-top: 1px;
}

.lv-alert-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

@media (max-width: 599.98px) {
  .lv-alert {
    flex-wrap: wrap;
  }

  .lv-alert-body {
    flex-basis: calc(100% - 32px);
  }

  .lv-alert-actions {
    margin-left: 28px;
  }

  .lv-alert-detail {
    white-space: normal;
  }
}
</style>
