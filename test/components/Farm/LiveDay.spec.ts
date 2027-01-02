import { flushPromises, shallowMount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { FarmService, type DayPlan, type FilamentNeed } from '@/backend/farm.service'
import LiveDay from '@/components/Farm/live/LiveDay.vue'
import { neededText, needNote, printNotes, spoolsToFetch, swapCount } from '@/components/Farm/live/live-day'

// Made-up printers, orders and spools only
type Print = DayPlan['printers'][number]['prints'][number]
const black = { color: '#000000', paletteName: 'Black' }
const red = { color: '#ff0000', type: 'PLA', paletteName: 'Red' }
const print = (n: number, over: Partial<Print> = {}): Print => ({
  ref: `ORD-000${n}-1`,
  orderNumber: `000${n}`,
  startsAt: new Date(2026, 0, 5, 9 + n).toISOString(),
  endsAt: new Date(2026, 0, 5, 10 + n).toISOString(),
  estimated: false,
  needsSlicing: false,
  coloursKnown: true,
  swaps: [],
  shortages: [],
  ...over
})
const plan: DayPlan = {
  until: new Date(2026, 0, 5, 21).toISOString(),
  printers: [
    { printerId: 1, name: 'P1', prints: [print(1), print(2, { swaps: [{ slot: 'T0', out: black, load: red }] })] },
    { printerId: 2, name: 'P2', prints: [print(3, { swaps: [{ slot: 'T1', out: null, load: red }] })] }
  ]
}

const need: FilamentNeed = {
  filaments: [{ ...black, type: 'PLA', grams: 1210, units: 3, unitsWithoutGrams: 1, loadedGrams: 400 }],
  unitsUnknown: 2
}

afterEach(() => vi.restoreAllMocks())

it('counts the swaps and the spools to get ready', () => {
  expect(swapCount(plan)).toBe(2)
  expect(spoolsToFetch(plan)).toEqual([{ name: 'Red PLA', color: '#ff0000', times: 2 }])
  const shortages = [{ label: 'AMS 1·1', paletteName: null, neededGrams: 120, leftGrams: 80 }]
  expect(printNotes(print(1, { shortages, needsSlicing: true, coloursKnown: false }))).toEqual([
    'AMS 1·1 may run out: needs 120 g, about 80 g left',
    'Slice it first',
    'Colours not known yet'
  ])
})

it('says how much filament the open orders need', () => {
  const [f] = need.filaments
  expect(neededText({ ...f, unitsWithoutGrams: 0, loadedGrams: null })).toBe('1.2 kg')
  expect(neededText({ ...f, grams: 0, unitsWithoutGrams: 2, loadedGrams: null })).toBe('2 units not sliced')
  expect(needNote(need)).toBe('Compare it with what is on your shelf. 2 units not counted: colours not known yet.')
})

it('lists each printer with its swaps, and is hidden without a plan', async () => {
  const menu = { template: '<div class="menu"><slot name="activator" :props="{}" /><slot /></div>' }
  const plain = { template: '<div><slot /></div>' }
  const mount = async () => {
    const wrapper = shallowMount(LiveDay, { global: { stubs: { VMenu: menu, VCard: plain, VBtn: plain } } })
    await flushPromises()
    return wrapper
  }
  const get = vi.spyOn(FarmService, 'getLiveDay').mockResolvedValue(plan)
  const filament = vi.spyOn(FarmService, 'getLiveFilament').mockResolvedValue(need)
  const wrapper = await mount()
  expect(wrapper.text()).toContain('Spools (2)')
  expect(wrapper.findAll('li').map((li) => li.text().replace(/\s+/g, ' '))).toEqual([
    expect.stringContaining('ORD-0001-1'),
    expect.stringMatching(/ORD-0002-1.*T0:.*Black →.*Red/),
    expect.stringMatching(/ORD-0003-1.*T1:.*load.*Red/)
  ])
  wrapper.unmount()

  expect(wrapper.find('.ld-need').text()).toMatch(/Black PLA\s*1\.2 kg \+ 1 unit not sliced, 400 g on loaded spools/)

  get.mockResolvedValue({ ...plan, printers: [] })
  expect((await mount()).text()).toContain('Filament for all open orders')
  filament.mockRejectedValue(new Error())
  expect((await mount()).find('.menu').exists()).toBe(false)
  get.mockRejectedValue(new Error())
  expect((await mount()).find('.menu').exists()).toBe(false)
})
