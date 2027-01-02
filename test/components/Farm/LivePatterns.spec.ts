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

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(FarmService, 'listRepairs').mockResolvedValue({ repairs: [] })
})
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

it('takes what was repaired, and shows how it turned out', async () => {
  const get = vi.spyOn(FarmService, 'getLivePatterns').mockResolvedValue({ patterns: [pattern('T2')] })
  const list = vi.mocked(FarmService.listRepairs)
  const add = vi.spyOn(FarmService, 'addRepair').mockRejectedValueOnce(new Error()).mockResolvedValue(undefined)
  const wrapper = shallowMount(LivePatterns, {
    props: { printers: [{ printerId: 4, name: 'P4' }] },
    global: { stubs: { VMenu: slots, VCard: plain, VBtn: { template: '<button><slot /></button>' } } }
  })
  await flushPromises()
  const press = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!.trigger('click')

  await press('I repaired it')
  await wrapper.find('form input').setValue('  New feeder ')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(wrapper.find('[role=alert]').text()).toContain('could not be saved')

  get.mockResolvedValue({ patterns: [] })
  list.mockResolvedValue({
    repairs: [
      {
        id: 1,
        patternId: 'T2',
        problem: 'P1: filament tangle on T2',
        printerId: 1,
        printerName: 'P1',
        fix: 'New feeder',
        doneAt: '2026-01-06T14:05:00.000Z',
        outcome: 'quiet',
        outcomeText: 'Not seen again yet today (0 prints), was 4 in 14 days'
      }
    ]
  })
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(add).toHaveBeenLastCalledWith({ patternId: 'T2', fix: 'New feeder' })
  expect(wrapper.text()).not.toContain('Keeps happening')
  expect(wrapper.find('li').text()).toMatch(/New feeder.*Not seen again yet/)

  await press('Add other work on a printer')
  await wrapper.find('select').setValue(4)
  await wrapper.find('form input').setValue('Greased the rails')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(add).toHaveBeenLastCalledWith({ printerId: 4, fix: 'Greased the rails' })
})
