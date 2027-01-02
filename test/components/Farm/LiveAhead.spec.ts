import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { FarmService, type WeekAhead, type WhatIf } from '@/backend/farm.service'
import LiveAhead from '@/components/Farm/live/LiveAhead.vue'
import { roomText, whatIfLines, workText } from '@/components/Farm/live/live-ahead'

// Made-up printers and orders only
const at = new Date(2026, 0, 8, 14).toISOString()
const model: WeekAhead['models'][number] = {
  printerModel: 'U1',
  working: 2,
  out: ['P4'],
  units: 12,
  unitsNotReady: 2,
  busyUntil: at,
  unitsLater: 0,
  printSeconds: 6 * 3600,
  room: 14
}
const whatIf: WhatIf = { name: 'P2', until: at, outNow: false, late: [], later: [], rescued: [], lateAnyway: 0 }

afterEach(() => void vi.restoreAllMocks())

it('says how much room there is, or that it is full', () => {
  expect(roomText(model)).toBe('Room for 14 more prints of about 6 h')
  expect(roomText({ ...model, room: 0 })).toBe('Full')
  expect(roomText({ ...model, unitsLater: 1 })).toBe('Full: 1 unit will not be done within the week')
  expect(roomText({ ...model, working: 0 })).toBe('No working printer')
  expect(workText(model)).toMatch(/^3 printers \(out: P4\), 12 units to print, 2 not ready yet, done by .*8/)
  expect(workText({ ...model, working: 1, out: [], units: 0, busyUntil: null })).toBe('1 printer, nothing waiting')
})

it('puts the answer in words', () => {
  expect(whatIfLines(whatIf)).toEqual([expect.stringMatching(/^P2 out until .*: no other order would be late$/)])
  expect(
    whatIfLines({ ...whatIf, late: [{ orderNumber: '0005', text: '#0005: ship by Wed 7 Jan' }], lateAnyway: 2 })
  ).toEqual([expect.stringMatching(/1 order would be late$/), '#0005: ship by Wed 7 Jan', 'Late either way: 2'])
  expect(whatIfLines({ ...whatIf, outNow: true, rescued: ['0004', '0005'] })).toEqual([
    expect.stringMatching(/^P2 is out of use now\. If it is back/),
    '#0004, #0005 would make their dates'
  ])
  expect(whatIfLines({ ...whatIf, outNow: true })[1]).toContain('No late order')
})

it('asks the server, and drops the answer when the question changes', async () => {
  vi.spyOn(FarmService, 'getLiveAhead').mockResolvedValue({ until: at, models: [model], unitsWithoutPrinter: 1 })
  const ask = vi.spyOn(FarmService, 'getWhatIf').mockResolvedValueOnce(whatIf).mockRejectedValue(new Error())
  const wrapper = mount(LiveAhead, { props: { printers: [{ printerId: 2, name: 'P2' }] } })
  await flushPromises()
  expect(wrapper.text()).toContain('1 unit no working printer can take')
  await wrapper.find('select').setValue(2)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(ask).toHaveBeenCalledWith(2, 2, false)
  expect(wrapper.find('[role=status]').text()).toContain('no other order would be late')
  await wrapper.find('input').setValue(true)
  expect(wrapper.find('[role=status]').exists()).toBe(false)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(wrapper.find('[role=status]').text()).toContain('could not be worked out')
})
