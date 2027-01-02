<template>
  <div
    class="lv-overview"
    :class="{ 'is-classic': classic, 'farm-metrics': !classic && !wall }"
    role="status"
    aria-label="Farm overview"
  >
    <button
      v-for="s in shownStats"
      :key="s.key"
      :data-stat="s.key"
      v-show="showMetric(s)"
      type="button"
      class="lv-stat"
      :class="[s.tone ? `tone-${s.tone}` : null, { 'is-active': s.filter && activeFilter === s.filter, 'is-zero': !s.value && s.dimWhenZero, 'needs-turnaround': s.urgent && s.value > 0 }]"
      :disabled="!s.filter || wall"
      :title="s.title"
      :aria-pressed="s.filter && !wall ? activeFilter === s.filter : undefined"
      @click="s.filter && emit('filter', s.filter)"
    >
      <v-icon v-if="classic" size="18" class="lv-stat-icon" aria-hidden="true">{{ classicIcons[s.key] }}</v-icon>
      <span class="lv-stat-text">
        <span class="lv-stat-value">{{ s.display ?? s.value }}</span>
        <span class="lv-stat-label">{{ s.label }}</span>
      </span>
    </button>

    <div
      v-if="!wall && classic && foldedStats.length"
      class="lv-stat lv-stat-folded"
      :title="`Nothing ${foldedStats.map((s) => s.label.toLowerCase()).join(', ')} right now`"
    >
      <span class="lv-stat-label">{{ foldedStats.map((s) => s.label).join(' · ') }}: 0</span>
    </div>

    <div
      v-if="!wall"
      class="lv-stat lv-stat-wide"
      :title="nextDone ? `${nextDone.name} finishes ~${nextDone.at}` : 'No print running'"
    >
      <v-icon v-if="classic" size="18" class="lv-stat-icon" aria-hidden="true">schedule</v-icon>
      <span class="lv-stat-text">
        <span class="lv-stat-value">{{ nextDone ? (classic ? nextDone.inText : nextDone.at) : '—' }}</span>
        <span class="lv-stat-label text-truncate">{{ classic ? (nextDone ? `Next done · ${nextDone.name}` : 'Next done') : 'Next finish' }}</span>
      </span>
      <span
        v-if="doneWithinHour && (classic || expanded)"
        class="lv-stat-aside"
      >{{ doneWithinHour }} within 1h</span>
    </div>
    <button v-if="!classic && !wall" type="button" class="farm-stats-toggle"
      :aria-expanded="expanded" aria-label="Additional farm statistics" @click="expanded = !expanded">
      <v-icon>{{ expanded ? 'expand_less' : 'expand_more' }}</v-icon>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LivePrinter } from '@/backend/farm.service'
import { displayStatus, duration, eta, turnaroundPriority, type LiveAlert, type StatusStyle } from './live-model'
import type { LiveFilter } from './live-prefs'

const props = defineProps<{
  printers: LivePrinter[]
  alertsByPrinter: Map<number, LiveAlert[]>
  queueCount: number | null
  /** The printers that something waits for, which they can print */
  withWork: Set<number>
  now: number
  activeFilter: LiveFilter
  wall?: boolean
  classic?: boolean
}>()

const emit = defineEmits<{ filter: [LiveFilter] }>()

interface Stat {
  key: string
  label: string
  value: number
  display?: string
  tone?: StatusStyle['tone']
  urgent?: boolean
  filter?: LiveFilter
  title: string
  dimWhenZero?: boolean
  /** At zero it folds into the one quiet "…: 0" tile, unless its filter is on */
  foldWhenZero?: boolean
}

/** Share of the running prints that should be done by the time you go and check */
const CHECK_SHARE = 0.8

const classicIcons: Record<string, string> = {
  total: 'print',
  printing: 'play_circle',
  finished: 'task_alt',
  idle: 'radio_button_unchecked',
  paused: 'pause_circle',
  offline: 'cloud_off',
  attention: 'report',
  util: 'speed',
  check: 'alarm',
  queue: 'queue'
}

const running = computed(() =>
  props.printers
    .filter((p) => p.enabled && p.state === 'printing' && p.remainingSeconds !== null)
    .sort((a, b) => a.remainingSeconds! - b.remainingSeconds!)
)

const stats = computed<Stat[]>(() => {
  const enabled = props.printers.filter((p) => p.enabled)
  const statuses = enabled.map(displayStatus)
  const count = (...s: string[]) => statuses.filter((x) => s.includes(x)).length
  const printing = count('printing', 'heating')
  const attention = enabled.filter((p) =>
    (props.alertsByPrinter.get(p.printerId) ?? []).some((a) => a.severity !== 'info')
  ).length
  const utilisation = enabled.length ? Math.round((printing / enabled.length) * 100) : 0
  const disabled = props.printers.length - enabled.length
  const workFor = (...s: string[]) =>
    enabled.some((p, i) => s.includes(statuses[i]) && props.withWork.has(p.printerId))
  const finished = turnaroundPriority('complete', workFor('complete', 'cancelled'))
  const idle = turnaroundPriority('idle', workFor('idle'))
  const utilisationStat: Stat = {
    key: 'util',
    label: 'Utilisation',
    value: utilisation,
    display: `${utilisation}%`,
    tone: props.classic ? undefined : utilisation >= 75 ? 'green' : utilisation >= 50 ? 'amber' : 'red',
    title: 'Printing right now, out of all enabled printers'
  }
  // The time to walk over: most of the running prints (not all, so one long print can't hold it back) are done
  const timed = running.value.length
  const doneByCheck = Math.ceil(timed * CHECK_SHARE)
  const checkIn = timed ? running.value[doneByCheck - 1].remainingSeconds! : null
  const average = timed ? running.value.reduce((sum, p) => sum + p.remainingSeconds!, 0) / timed : null
  const checkStat: Stat = {
    key: 'check',
    label: timed ? `Check printers · ${doneByCheck} of ${timed} done` : 'Check printers',
    value: timed,
    display: checkIn === null ? '—' : eta(props.now, checkIn),
    title: checkIn === null
      ? 'No print running'
      : `In ${duration(checkIn)}, ${doneByCheck} of ${timed} running prints will have finished. Average time left: ${duration(average!)}`,
    dimWhenZero: true
  }
  const list: Stat[] = [
    {
      key: 'total',
      label: 'Printers',
      value: enabled.length,
      filter: 'all',
      title: disabled ? `${enabled.length} enabled, ${disabled} disabled` : `${enabled.length} printers`
    },
    { key: 'printing', label: 'Printing', value: printing, tone: 'green', filter: 'printing', title: 'Printing or heating up', dimWhenZero: true },
    { key: 'finished', label: 'Finished', value: count('complete', 'cancelled'), tone: finished?.tone ?? 'amber', filter: 'finished', title: finished?.action ?? 'Finished or cancelled: bed needs clearing', dimWhenZero: true, urgent: !!finished },
    { key: 'idle', label: 'Idle', value: count('idle'), tone: idle?.tone ?? 'grey', filter: 'idle', title: idle?.action ?? 'Idle: available for a job', dimWhenZero: true, urgent: !!idle },
    { key: 'paused', label: 'Paused', value: count('paused'), tone: 'amber', filter: 'paused', title: 'Paused', dimWhenZero: true, foldWhenZero: true },
    { key: 'offline', label: 'Offline', value: count('offline', 'unknown'), tone: 'muted', filter: 'offline', title: 'Offline or status unknown', dimWhenZero: true, foldWhenZero: true },
    {
      key: 'attention',
      label: 'Attention',
      value: attention,
      tone: attention ? 'red' : 'grey',
      filter: 'attention',
      title: 'Printers with a red or amber alert (acknowledged ones included)',
      dimWhenZero: true
    },
    utilisationStat,
    checkStat
  ]
  if (props.queueCount !== null) {
    list.push({ key: 'queue', label: 'In queue', value: props.queueCount, title: 'Jobs in the print queue', dimWhenZero: true })
  }
  if (props.wall) {
    return [
      utilisationStat,
      { key: 'printing', label: 'Printing', value: printing, display: `${printing} / ${enabled.length}`, tone: 'green', title: 'Printing or heating up' },
      { key: 'queue', label: 'Queue', value: props.queueCount ?? 0, display: props.queueCount === null ? '—' : undefined, title: 'Jobs in the print queue' },
      checkStat
    ]
  }
  if (props.classic) return list
  const order = ['total', 'printing', 'idle', 'offline', 'util', 'paused', 'finished', 'attention', 'check', 'queue']
  return order.flatMap((key) => list.filter((stat) => stat.key === key))
})

const folds = (s: Stat) => (s.foldWhenZero || (props.classic && ['attention', 'finished', 'idle', 'queue'].includes(s.key))) && !s.value && props.activeFilter !== s.filter
const expanded = ref(false)
const shownStats = computed(() => stats.value.filter(s =>
  props.classic || props.wall ? !folds(s) : true
))
function showMetric(s: Stat) {
  return props.classic || props.wall || expanded.value
    || ['total', 'printing', 'idle', 'offline', 'util'].includes(s.key)
    || (!!s.filter && s.filter === props.activeFilter)
    || (['paused', 'finished'].includes(s.key) && s.value > 0)
}
const foldedStats = computed(() => stats.value.filter(folds))

const nextDone = computed(() => {
  const p = running.value[0]
  if (!p) return null
  return { name: p.name, inText: duration(p.remainingSeconds!), at: eta(props.now, p.remainingSeconds!) }
})

const doneWithinHour = computed(() => running.value.filter((p) => p.remainingSeconds! <= 3600).length)
</script>

<style scoped>
.lv-overview {
  display: flex;
  flex-wrap: wrap;
  gap: 1px;
  background: var(--lv-border);
  border: 1px solid var(--lv-border);
  border-radius: 10px;
  overflow: hidden;
}

.lv-stat {
  flex: 1 1 92px;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 62px;
  padding: 6px 12px;
  background: var(--lv-surface);
  color: var(--lv-text);
  text-align: left;
  border: 0;
  font: inherit;
  position: relative;
}

button.lv-stat:not(:disabled) {
  cursor: pointer;
}

button.lv-stat:not(:disabled):hover {
  background: var(--lv-surface-2);
}

.lv-stat.needs-turnaround,
button.lv-stat.needs-turnaround:not(:disabled):hover {
  background: color-mix(in srgb, var(--lv-tone) 15%, var(--lv-surface));
  box-shadow: inset 0 3px var(--lv-tone);
}

button.lv-stat:focus-visible {
  outline: 2px solid var(--lv-blue);
  outline-offset: -2px;
}

.lv-stat.is-active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: var(--lv-tone, var(--lv-text-2));
}

.lv-stat-folded {
  flex: 1 0 100%;
  order: 1;
  min-height: 22px;
  padding-block: 2px;
}

.lv-stat-folded .lv-stat-label {
  color: var(--lv-text-3);
  white-space: nowrap;
}

.lv-stat-wide {
  flex: 1.4 1 138px;
  min-width: 0;
}

.lv-stat-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.15;
}

.lv-stat-value {
  color: var(--lv-tone, var(--lv-text));
  font-size: 1.25rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.lv-stat-label {
  font-size: 0.72rem;
  color: var(--lv-text-2);
  letter-spacing: 0.02em;
}

.lv-stat-aside {
  margin-left: auto;
  font-size: 0.72rem;
  color: var(--lv-text-2);
  white-space: nowrap;
}

.lv-stat.is-zero .lv-stat-value {
  color: var(--lv-text-3);
}

.is-classic .lv-stat {
  flex-basis: 110px;
  min-height: 56px;
  padding: 8px 14px;
}

.is-classic .lv-stat-folded {
  flex: 0 1 auto;
  order: 0;
}

.is-classic .lv-stat-wide {
  flex: 2 1 220px;
}

.is-classic .lv-stat-value {
  color: var(--lv-text);
}

.is-classic .lv-stat-icon {
  color: var(--lv-tone, var(--lv-text-2));
  opacity: 0.9;
}

.is-classic .lv-stat.is-zero :is(.lv-stat-icon, .lv-stat-value) {
  color: var(--lv-text-3);
}

@media (max-width: 599.98px) {
  .lv-stat,
  .is-classic .lv-stat {
    flex: 1 1 30%;
    min-height: 48px;
    padding: 6px 10px;
    gap: 6px;
  }

  .lv-stat-wide,
  .is-classic .lv-stat-wide,
  .lv-overview:not(.is-classic) .lv-stat-folded {
    flex-basis: 100%;
  }

  .lv-stat-value {
    font-size: 1.05rem;
  }
}

.farm-stats-toggle {
  background: var(--lv-surface);
  min-width: 40px;
  color: var(--lv-text-2);
}
.farm-metrics .lv-stat { min-width: 0; flex: 1 1 110px; }
.farm-metrics .lv-stat-value { font-size: 1.55rem; }
.farm-metrics .lv-stat-label { font-size: .83rem; }
.farm-metrics [data-stat=util] .lv-stat-value { color: var(--lv-text); }
.farm-metrics .lv-stat-text { flex: 1; }
.farm-metrics .lv-stat-aside { display: none; }
@media (max-width: 699px) {
  .farm-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)) 36px; }
  .farm-metrics .lv-stat { padding: 4px 1px; min-height: 58px; text-align: center; }
  .farm-metrics .lv-stat-label { font-size: .7rem; overflow-wrap: anywhere; }
  .farm-metrics .lv-stat-text { flex-direction: column-reverse; }
  .farm-metrics .lv-stat-value { font-size: 1.18rem; }
  .farm-stats-toggle { grid-area: 1 / 5; min-width: 0; grid-row: 1 / span 3; }
  .farm-metrics:has(.farm-stats-toggle[aria-expanded=false]) :is([data-stat=util], .lv-stat-wide) { display: none; }
}
</style>
