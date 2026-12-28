import { flushPromises, shallowMount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FarmService } from '@/backend/farm.service'
import { FileStorageService } from '@/backend/file-storage.service'
import FarmView from '@/components/Farm/FarmView.vue'

const printer = { printerId: 1, name: 'Printer 1', printerModel: null } as any
let order: number[]
let wrapper: ReturnType<typeof shallowMount>
const vm = () => wrapper.vm as any
const shown = () => vm().pool.map((j: any) => j.id)

beforeEach(async () => {
  vi.useFakeTimers()
  order = [1, 2, 3]
  vi.spyOn(FarmService, 'listPrinters').mockResolvedValue([printer])
  vi.spyOn(FarmService, 'listPool').mockImplementation(async () => order.map((id) => ({ id })) as any)
  vi.spyOn(FileStorageService, 'listFiles').mockResolvedValue({ files: [] } as any)
  wrapper = shallowMount(FarmView, { global: { plugins: [createVuetify()] } })
  await flushPromises()
})
afterEach(() => {
  wrapper.unmount()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('moves a job twice when the arrow is clicked twice quickly', async () => {
  vi.spyOn(FarmService, 'reorderPool').mockImplementation(async (ids) => {
    await new Promise((r) => setTimeout(r, 100))
    order = ids
  })
  vm().move(2, -1)
  vm().move(1, -1)
  expect(shown()).toEqual([3, 1, 2])
  await vi.advanceTimersByTimeAsync(300)
  expect(order).toEqual([3, 1, 2])
  expect(shown()).toEqual([3, 1, 2])
})

it('goes back to the saved order when a move fails', async () => {
  vi.spyOn(FarmService, 'reorderPool').mockRejectedValue(new Error())
  await expect(vm().move(2, -1)).rejects.toThrow()
  expect(shown()).toEqual([1, 2, 3])
})

it('saves a model that was typed just before leaving the page', async () => {
  const save = vi.spyOn(FarmService, 'updatePrinter').mockResolvedValue({} as any)
  vm().onModelInput(printer, 'P1S')
  expect(save).not.toHaveBeenCalled()
  wrapper.unmount()
  expect(save).toHaveBeenCalledExactlyOnceWith(1, { printerModel: 'P1S' })
})
