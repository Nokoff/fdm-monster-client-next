import { shallowMount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { expect, it } from 'vitest'
import type { LivePrinter } from '@/backend/farm.service'
import LiveOverviewStrip from '@/components/Farm/live/LiveOverviewStrip.vue'
import { eta } from '@/components/Farm/live/live-model'

const printer = (printerId: number, state: string, hours: number | null) => ({
  printerId,
  name: `Printer ${printerId}`,
  enabled: true,
  state,
  remainingSeconds: hours === null ? null : hours * 3600
}) as LivePrinter

const checkTile = (printers: LivePrinter[]) =>
  shallowMount(LiveOverviewStrip, {
    props: { printers, alertsByPrinter: new Map(), queueCount: null, hasWaitingWork: false, now: 0, activeFilter: 'all' },
    global: { plugins: [createVuetify()] }
  }).findAll('.lv-stat').find((tile) => tile.text().includes('Check printers'))!

it('picks the time when 80% of the running prints are done, ignoring a long straggler', () => {
  const printers = [1, 2, 3, 4, 20].map((hours, i) => printer(i + 1, 'printing', hours))
  const tile = checkTile([...printers, printer(6, 'idle', null), printer(7, 'paused', 30)])
  expect(tile.text()).toContain(eta(0, 4 * 3600))
  expect(tile.text()).toContain('4 of 5 done')
  expect(tile.attributes('title')).toContain('Average time left: 6h 0m')
})

it('shows a dash when nothing is printing', () => {
  expect(checkTile([printer(1, 'idle', null)]).text()).toContain('—')
})

it('keeps idle and offline filters visible and expands secondary statistics', async () => {
  const wrapper = shallowMount(LiveOverviewStrip, {
    props: {
      printers: [{ ...printer(1, 'idle', null), online: true }, printer(2, 'offline', null)],
      alertsByPrinter: new Map(), queueCount: 1, hasWaitingWork: false, now: 0, activeFilter: 'all'
    },
    global: { plugins: [createVuetify()] }
  })
  expect(wrapper.get('[data-stat="idle"]').text()).toContain('1')
  await wrapper.get('[data-stat="offline"]').trigger('click')
  expect(wrapper.emitted('filter')).toEqual([['offline']])
  expect(wrapper.get('[data-stat="check"]').attributes("style")).toContain("display: none")
  await wrapper.get('.farm-stats-toggle').trigger('click')
  expect(wrapper.get('[data-stat="check"]').attributes("style") ?? "").not.toContain("display: none")
  expect(wrapper.get('[data-stat="queue"]').text()).toContain('1')
})
