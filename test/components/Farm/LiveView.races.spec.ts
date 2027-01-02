import { flushPromises, shallowMount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { ref } from 'vue'
import { createVuetify } from 'vuetify'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PrintersService } from '@/backend'
import { FarmService, type LiveAlert, type LivePrinter, type PowerLossResumeStatus } from '@/backend/farm.service'
import { HeartfeltService, type HeartfeltOrder } from '@/backend/heartfelt.service'
import LiveView from '@/components/Farm/LiveView.vue'

vi.mock('@/queries/global-queue.query', () => ({
  useGlobalQueueQuery: () => ({ isSuccess: ref(false) })
}))

// Made-up printers and orders only
const printer = (over: Partial<LivePrinter> = {}) =>
  ({
    printerId: 1,
    name: 'Printer 1',
    printerType: 1,
    enabled: true,
    online: true,
    state: 'printing',
    fileName: 'a.gcode',
    hasThumbnail: true,
    camera: null,
    order: null,
    progress: 50,
    remainingSeconds: 600,
    temperatures: [],
    filaments: [],
    ...over
  }) as unknown as LivePrinter

const alert = (id: string, over: Partial<LiveAlert> = {}) =>
  ({ id, severity: 'warning', kind: 'operational', printerId: 1, printerName: 'Printer 1', title: 'Paused', detail: null, ...over }) as LiveAlert

const orders = () =>
  [{
    status: 'paid',
    number: '0001',
    units: [{ ref: 'ORD-0001-1', stage: 'ready_for_print', fileState: 'none', removed: false, sentToPrinterId: null }]
  }] as unknown as HeartfeltOrder[]

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

let live: ReturnType<typeof spyOnLive>
let wrapper: ReturnType<typeof mountLive>

const spyOnLive = () => vi.spyOn(FarmService, 'listLive')

function mountLive() {
  return shallowMount(LiveView, {
    global: {
      plugins: [createPinia(), createVuetify()],
      mocks: { $router: { resolve: (path: string) => ({ href: path }) } }
    }
  })
}
const vm = () => wrapper.vm as any

beforeEach(() => {
  vi.useFakeTimers()
  live = spyOnLive().mockImplementation(async () => [printer()])
  vi.spyOn(FarmService, 'getLiveThumbnailUrl').mockResolvedValue('blob:a')
  vi.spyOn(FarmService, 'getPowerLossResume').mockRejectedValue(new Error())
  vi.spyOn(FarmService, 'getTangleResume').mockRejectedValue(new Error())
  vi.spyOn(FarmService, 'getFeederResume').mockRejectedValue(new Error())
  vi.spyOn(FarmService, 'getLiveAlerts').mockResolvedValue({ alerts: [], settings: { lowUseBelow: 50, lowUseMinutes: 10, remindMinutes: 30 } })
  vi.spyOn(FarmService, 'getAiDetection').mockResolvedValue({ printers: [] })
  vi.spyOn(HeartfeltService, 'orders').mockImplementation(async () => orders())
  vi.spyOn(HeartfeltService, 'nextPrints').mockResolvedValue({})
  vi.spyOn(HeartfeltService, 'thumbnailUrl').mockRejectedValue(new Error())
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('URL', class extends URL {
    static revokeObjectURL = vi.fn()
  })
})

afterEach(() => {
  wrapper.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('says the server is the problem, not that there are no printers, when the first poll fails', async () => {
  live.mockRejectedValue(new Error())
  wrapper = mountLive()
  await flushPromises()
  expect(wrapper.get('.lv-empty').text()).toContain('Server not reachable')
  live.mockResolvedValue([])
  await vi.advanceTimersByTimeAsync(5000)
  expect(wrapper.get('.lv-empty').text()).toContain('No printers yet')
})

it('tries a model preview again after a failed download', async () => {
  const thumbnail = vi.spyOn(FarmService, 'getLiveThumbnailUrl').mockRejectedValueOnce(new Error())
  wrapper = mountLive()
  await vi.advanceTimersByTimeAsync(30_000)
  expect(thumbnail).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(40_000)
  expect(thumbnail).toHaveBeenCalledTimes(2)
  expect(vm().thumbnails[1]).toBe('blob:a')
})

it('drops the preview of the last print when it arrives after the next one started', async () => {
  const slow = deferred<string>()
  vi.spyOn(FarmService, 'getLiveThumbnailUrl').mockReturnValueOnce(slow.promise).mockResolvedValue('blob:b')
  wrapper = mountLive()
  await flushPromises()
  live.mockImplementation(async () => [printer({ fileName: 'b.gcode' })])
  await vi.advanceTimersByTimeAsync(5000)
  slow.resolve('blob:old')
  await flushPromises()
  expect(vm().thumbnails[1]).toBe('blob:b')
})

it('keeps a unit marked sent when an older orders answer arrives', async () => {
  vi.spyOn(HeartfeltService, 'setSentTo').mockResolvedValue(undefined as never)
  wrapper = mountLive()
  await flushPromises()
  const slow = deferred<HeartfeltOrder[]>()
  vi.spyOn(HeartfeltService, 'orders').mockReturnValueOnce(slow.promise)
  await vi.advanceTimersByTimeAsync(20_000)
  await vm().markSent('ORD-0001-1', 1)
  slow.resolve(orders())
  await flushPromises()
  expect(vm().webOrders[0].units[0].sentToPrinterId).toBe(1)
})

it('keeps a switch where it was put when an older status answer arrives', async () => {
  const status = (enabled: boolean) => ({ enabled, delaySeconds: 20, events: [] }) as PowerLossResumeStatus
  const slow = deferred<PowerLossResumeStatus>()
  vi.spyOn(FarmService, 'getPowerLossResume').mockReturnValueOnce(slow.promise)
  vi.spyOn(FarmService, 'setPowerLossResume').mockResolvedValue(status(true))
  wrapper = mountLive()
  await flushPromises()
  await vm().setPowerLoss(true)
  slow.resolve(status(false))
  await flushPromises()
  expect(vm().powerLoss.enabled).toBe(true)
})

it('keeps the next prints through one missed answer, not through several', async () => {
  const next = vi.spyOn(HeartfeltService, 'nextPrints').mockResolvedValueOnce({ 1: [] }).mockRejectedValue(new Error())
  wrapper = mountLive()
  await vi.advanceTimersByTimeAsync(25_000)
  expect(next).toHaveBeenCalledTimes(2)
  expect(vm().nextPrintsAvailable).toBe(true)
  await vi.advanceTimersByTimeAsync(50_000)
  expect(vm().nextPrintsAvailable).toBe(false)
})

it('takes back the stop question when that print has ended', async () => {
  const stop = vi.spyOn(PrintersService, 'stopPrintJob').mockResolvedValue(undefined as never)
  wrapper = mountLive()
  await flushPromises()
  vm().cardEvents(vm().printers[0]).stop()
  await vi.advanceTimersByTimeAsync(5000)
  expect(vm().stopTarget).not.toBeNull()
  live.mockImplementation(async () => [printer({ fileName: 'b.gcode' })])
  await vi.advanceTimersByTimeAsync(5000)
  expect(vm().stopTarget).toBeNull()
  await vm().confirmStop()
  expect(stop).not.toHaveBeenCalled()
})

it('shows a pause at once, also when a poll came in between', async () => {
  const slow = deferred<void>()
  vi.spyOn(PrintersService, 'pausePrintJob').mockReturnValue(slow.promise as never)
  wrapper = mountLive()
  await flushPromises()
  vm().cardEvents(vm().printers[0])['toggle-pause']()
  await vi.advanceTimersByTimeAsync(5000)
  slow.resolve()
  await flushPromises()
  expect(vm().printers[0].state).toBe('paused')
})

it('tries a camera that stopped loading again by itself', async () => {
  wrapper = mountLive()
  await flushPromises()
  vm().cardEvents(vm().printers[0])['camera-error']()
  expect(vm().cardProps(vm().printers[0]).cameraFailed).toBe(true)
  await vi.advanceTimersByTimeAsync(35_000)
  expect(vm().cardProps(vm().printers[0]).cameraFailed).toBe(false)
})

it('takes back a bed marked clear on the wrong printer', async () => {
  const save = vi.spyOn(FarmService, 'setBedClear').mockResolvedValue({} as never)
  live.mockImplementation(async () => [printer({ state: 'complete' }), printer({ printerId: 2, name: 'Printer 2', state: 'complete' })])
  wrapper = mountLive()
  await flushPromises()

  await vm().markBedCleared(vm().printers[1])
  expect(vm().bedUndo).toEqual({ printerId: 2, name: 'Printer 2' })
  await vm().undoBedCleared()
  expect(save.mock.calls).toEqual([[2, true], [2, false]])
  expect(vm().printers[1].bedClear).toBe(false)
  expect(vm().bedUndo).toBeNull()
})

it('counts the printers that need someone in the browser tab', async () => {
  document.title = 'App'
  live.mockImplementation(async () => [
    printer({ state: 'paused', alerts: [alert('1:paused')] }),
    printer({ printerId: 2, state: 'offline', online: false, alerts: [alert('2:offline')] }),
    printer({ printerId: 3, state: 'error', alerts: [alert('3:error:', { severity: 'critical', kind: 'hardware' })] })
  ])
  wrapper = mountLive()
  await flushPromises()
  expect(document.title).toBe('(2) Live · App')
  vm().ack('1:paused')
  await flushPromises()
  expect(document.title).toBe('(1) Live · App')
  wrapper.unmount()
  expect(document.title).toBe('App')
})

it("shows the server's farm alert since it started, and changes when it counts for the whole farm", async () => {
  const since = '2026-01-05T08:00:00.000Z'
  const lowUse = alert('farm:low-utilisation', { printerId: null, printerName: 'Farm', since })
  // The printers' own alerts come with the printers: not listed twice
  const answer = { alerts: [lowUse, alert('1:paused')], settings: { lowUseBelow: 40, lowUseMinutes: 20, remindMinutes: 30 } }
  vi.spyOn(FarmService, 'getLiveAlerts').mockResolvedValue(answer)
  wrapper = mountLive()
  await flushPromises()
  expect(vm().allAlerts.map((a: LiveAlert) => a.id)).toEqual(['farm:low-utilisation'])
  expect(vm().firstSeen['farm:low-utilisation']).toBe(Date.parse(since))
  expect(vm().alertSettings.lowUseBelow).toBe(40)

  const save = vi.spyOn(FarmService, 'setLiveAlertSettings').mockResolvedValue({ settings: { lowUseBelow: 0, lowUseMinutes: 20, remindMinutes: 30 } })
  vi.spyOn(FarmService, 'getLiveAlerts').mockResolvedValue({ alerts: [], settings: { lowUseBelow: 0, lowUseMinutes: 20, remindMinutes: 30 } })
  await vm().setAlertSettings({ lowUseBelow: 0 })
  await flushPromises()
  expect(save).toHaveBeenCalledWith({ lowUseBelow: 0 })
  expect(vm().allAlerts).toEqual([])
})

it('leaves a printer alone when what waits does not suit it', async () => {
  live.mockImplementation(async () => [
    printer({ state: 'idle' }),
    printer({ printerId: 2, name: 'Printer 2', state: 'idle' }),
    printer({ printerId: 3, name: 'Printer 3', state: 'idle', queuedJobs: 1 })
  ])
  vi.spyOn(HeartfeltService, 'orders').mockResolvedValue(
    orders().map((o) => ({ ...o, units: o.units.map((u) => ({ ...u, fileState: 'ready', fileStorageId: 'f' })) })) as HeartfeltOrder[]
  )
  // The server matched the multicolour unit to printer 2; printer 1 is kept for single colour
  vi.spyOn(HeartfeltService, 'nextPrints').mockResolvedValue({ 2: [{ ref: 'ORD-0001-1', missing: [], slots: [] }] } as never)
  wrapper = mountLive()
  await flushPromises()
  expect(vm().upNextEntries).toHaveLength(1)
  expect(vm().printers.map((p: LivePrinter) => vm().cardProps(p).hasWork)).toEqual([false, true, true])
})
