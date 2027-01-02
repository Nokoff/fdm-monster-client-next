import { createPinia } from 'pinia'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FarmService, type LivePrinter } from '@/backend/farm.service'
import { PrintersService } from '@/backend/printers.service'
import PrinterActionView from '@/components/Farm/PrinterActionView.vue'

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { id: '3' } }) }))

// Made-up printer only
const printer = (over: object) =>
  ({
    printerId: 3,
    name: 'P3',
    enabled: true,
    online: true,
    state: 'paused',
    progress: 41.6,
    remainingSeconds: 600,
    temperatures: [],
    camera: null,
    order: { units: [{ ref: 'ORD-0001-1' }] },
    alerts: [{ id: 'a', title: 'Filament runout', detail: 'T1 is empty', action: 'Load a spool' }],
    bedClear: false,
    ...over
  }) as unknown as LivePrinter
const live = vi.spyOn(FarmService, 'listLive')
const mountPage = async () => {
  const wrapper = shallowMount(PrinterActionView, {
    global: {
      plugins: [createPinia()],
      stubs: { VBtn: { template: '<button><slot /></button>' } }
    }
  })
  await flushPromises()
  const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)
  return { wrapper, button }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it('resumes only when the button is pressed, and says why it could not', async () => {
  live.mockResolvedValue([printer({})])
  const resume = vi
    .spyOn(PrintersService, 'resumePrintJob')
    .mockRejectedValueOnce({ response: { data: { error: 'no filament' } } })
    .mockResolvedValue(undefined as never)
  const { wrapper, button } = await mountPage()
  expect(wrapper.text()).toMatch(/P3.*ORD-0001-1.*42%.*Filament runout.*T1 is empty.*Load a spool/)
  expect(resume).not.toHaveBeenCalled()
  await button('Resume')!.trigger('click')
  await flushPromises()
  expect(wrapper.find('[role=alert]').text()).toBe('That did not work: no filament.')

  live.mockResolvedValue([printer({ state: 'printing', alerts: [] })])
  await button('Resume')!.trigger('click')
  await flushPromises()
  expect(resume).toHaveBeenLastCalledWith(3)
  expect(wrapper.text()).toContain('Told the printer to resume')
  expect(button('Resume')).toBeUndefined()
  wrapper.unmount()
})

it('marks the bed clear, which can be undone', async () => {
  live.mockResolvedValue([printer({ state: 'complete' })])
  const clear = vi.spyOn(FarmService, 'setBedClear').mockResolvedValue(undefined)
  const { wrapper, button } = await mountPage()
  live.mockResolvedValue([printer({ state: 'complete', bedClear: true })])
  await button('Bed is clear')!.trigger('click')
  await flushPromises()
  expect(clear).toHaveBeenLastCalledWith(3, true)
  expect(button('Bed is clear')).toBeUndefined()
  live.mockResolvedValue([printer({ state: 'complete' })])
  await button('Undo: the bed is not clear')!.trigger('click')
  await flushPromises()
  expect(clear).toHaveBeenLastCalledWith(3, false)
  expect(button('Bed is clear')).toBeDefined()
  wrapper.unmount()
})

it('offers nothing for an old message, and says so when the printer or the farm is gone', async () => {
  live.mockResolvedValue([printer({ state: 'idle' })])
  const { wrapper, button } = await mountPage()
  expect(wrapper.text()).toContain('Nothing to do here right now')
  expect(button('Resume')).toBeUndefined()
  live.mockResolvedValue([])
  await vi.advanceTimersByTimeAsync(5000)
  expect(wrapper.text()).toContain('not on the farm any more')
  live.mockRejectedValue(new Error())
  await vi.advanceTimersByTimeAsync(5000)
  expect(wrapper.text()).toContain('cannot be reached')
  wrapper.unmount()
})

it('stops a print after asking, but not the one that came after it', async () => {
  live.mockResolvedValue([printer({ state: 'printing', fileName: 'a.gcode', layer: 3, totalLayers: 80 })])
  const stop = vi.spyOn(PrintersService, 'stopPrintJob').mockResolvedValue(undefined as never)
  const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
  const { wrapper, button } = await mountPage()
  expect(wrapper.text()).toContain('42%, layer 3 of 80')
  await button('Stop the print')!.trigger('click')
  await flushPromises()
  expect(stop).not.toHaveBeenCalled()

  live.mockResolvedValueOnce([printer({ state: 'printing', fileName: 'b.gcode' })])
  await button('Stop the print')!.trigger('click')
  await flushPromises()
  expect(stop).not.toHaveBeenCalled()
  expect(wrapper.find('[role=alert]').text()).toContain('already ended')

  await button('Stop the print')!.trigger('click')
  await flushPromises()
  expect(ask).toHaveBeenCalledTimes(3)
  expect(stop).toHaveBeenCalledExactlyOnceWith(3)
  expect(wrapper.text()).toContain('Told the printer to stop')
  wrapper.unmount()
})
