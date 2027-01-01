import { flushPromises, shallowMount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FarmService, type FarmPattern } from '@/backend/farm.service'
import LivePatterns from '@/components/Farm/live/LivePatterns.vue'

// Made-up printers only
const pattern = (id: string): FarmPattern => ({
  id,
  kind: 'problem',
  printerId: 1,
  printerName: 'P1',
  title: `P1: filament tangle on ${id}`,
  detail: '4 times in 14 days, last Tue 14:05, 3 h lost',
  check: `Check the ${id} feeder`,
  times: 4,
  firstAt: '2026-01-01T10:00:00.000Z',
  lastAt: '2026-01-06T14:05:00.000Z',
  minutesLost: 180,
  trend: null
})

const slots = { template: '<div class="menu"><slot name="activator" :props="{}" /><slot /></div>' }
const plain = { template: '<div><slot /></div>' }
const mountPatterns = async () => {
  const wrapper = shallowMount(LivePatterns, { global: { stubs: { VMenu: slots, VCard: plain, VBtn: plain } } })
  await flushPromises()
  return wrapper
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('is hidden when nothing keeps happening, or the server refuses', async () => {
  const get = vi.spyOn(FarmService, 'getLivePatterns').mockResolvedValue({ patterns: [] })
  expect((await mountPatterns()).find('.menu').exists()).toBe(false)
  get.mockRejectedValue(new Error())
  expect((await mountPatterns()).find('.menu').exists()).toBe(false)
})

it('lists each with what to check, and looks again every 5 minutes until the page closes', async () => {
  const get = vi.spyOn(FarmService, 'getLivePatterns').mockResolvedValue({ patterns: [pattern('T2'), pattern('T0')] })
  const wrapper = await mountPatterns()
  expect(wrapper.text()).toContain('Keeps happening (2)')
  expect(wrapper.findAll('li').map((li) => li.text())).toEqual([
    expect.stringMatching(/filament tangle on T2.*4 times in 14 days.*Check the T2 feeder/),
    expect.stringContaining('T0')
  ])

  // A failed refresh keeps the list
  get.mockRejectedValueOnce(new Error())
  await vi.advanceTimersByTimeAsync(5 * 60_000)
  expect(get).toHaveBeenCalledTimes(2)
  expect(wrapper.findAll('li')).toHaveLength(2)

  get.mockResolvedValue({ patterns: [] })
  await vi.advanceTimersByTimeAsync(5 * 60_000)
  expect(wrapper.find('.menu').exists()).toBe(false)

  wrapper.unmount()
  await vi.advanceTimersByTimeAsync(20 * 60_000)
  expect(get).toHaveBeenCalledTimes(3)
})
