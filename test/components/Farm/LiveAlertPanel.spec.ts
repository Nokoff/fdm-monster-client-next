import { shallowMount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { expect, it } from 'vitest'
import type { LiveAlert } from '@/backend/farm.service'
import LiveAlertPanel from '@/components/Farm/live/LiveAlertPanel.vue'
import LiveSnooze from '@/components/Farm/live/LiveSnooze.vue'
import { needsSomeoneNow, readinessOf, riskText } from '@/components/Farm/live/live-model'

// Made-up alerts only
const alert = (id: string, over: Partial<LiveAlert> = {}): LiveAlert => ({
  id,
  severity: 'critical',
  kind: 'hardware',
  printerId: 1,
  printerName: 'P1',
  orderNumber: null,
  unit: null,
  title: `Title ${id}`,
  detail: null,
  action: 'Look',
  url: null,
  snooze: null,
  ...over
})
const snooze = { until: null, reason: 'Waiting for a part', by: 'someone', at: new Date().toISOString() }
const panel = (alerts: LiveAlert[], props: object = {}) =>
  shallowMount(LiveAlertPanel, {
    props: { alerts, acks: {}, firstSeen: {}, canSnooze: true, ...props },
    global: { plugins: [createVuetify()] }
  })

it('puts snoozed alerts away, with why once all are shown', async () => {
  const w = panel([alert('a'), alert('b', { snooze })])
  expect(w.text()).toContain('1 snoozed')
  expect(w.text()).toContain('Title a')
  expect(w.text()).not.toContain('Title b')
  ;(w.vm as any).expanded = true
  await w.vm.$nextTick()
  expect(w.text()).toContain('snoozed until it clears by someone: Waiting for a part')
})

it('offers a snooze on the server\'s alerts only, and to people who may act', () => {
  const own = alert('server', { snooze: undefined })
  expect(panel([alert('a'), own]).findAllComponents(LiveSnooze)).toHaveLength(1)
  expect(panel([alert('a')], { canSnooze: false }).findAllComponents(LiveSnooze)).toHaveLength(0)
  expect(panel([alert('a')], { wall: true }).findAllComponents(LiveSnooze)).toHaveLength(0)
})

it('never puts a fault off without an end', () => {
  const times = (a: LiveAlert) =>
    (shallowMount(LiveSnooze, { props: { alert: a }, global: { plugins: [createVuetify()] } }).vm as any).times.length
  expect([times(alert('a')), times(alert('a', { severity: 'warning' }))]).toEqual([4, 5])
})

it('says when an express order has to go on a printer that keeps failing', () => {
  expect(riskText({ printerRisk: 'its last 2 prints failed' } as never)).toMatch(/its last 2 prints failed\. No other/)
  expect(riskText({} as never)).toBeNull()
})

it('puts a unit that prints twice among what someone has to act on now', () => {
  expect(needsSomeoneNow(alert('order:x:twice:ORD-0001-1', { severity: 'warning' }))).toBe(true)
  expect(needsSomeoneNow(alert('1:kept-off-express', { severity: 'info' }))).toBe(false)
})

it('asks to check a file instead of calling it ready', () => {
  const s = { needsSlicing: false, missing: [], fileProblems: ['It prints 2 colours, the website says 4'] }
  expect(readinessOf(s as never).map((b) => b.label)).not.toContain('Ready to print')
  expect(readinessOf(s as never).map((b) => b.label)).toContain('Check the file')
})
