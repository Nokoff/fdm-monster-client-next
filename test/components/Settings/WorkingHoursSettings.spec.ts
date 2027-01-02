import { flushPromises, shallowMount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { afterEach, expect, it, vi } from 'vitest'
import { FarmService, type AttendedHours } from '@/backend/farm.service'
import WorkingHoursSettings from '@/components/Settings/WorkingHoursSettings.vue'

vi.mock('@/shared/snackbar.composable', () => ({ useSnackbar: () => ({ info: vi.fn(), error: vi.fn() }) }))
afterEach(() => void vi.restoreAllMocks())

async function open(hours: AttendedHours) {
  vi.spyOn(FarmService, 'attendedHours').mockResolvedValue(hours)
  const put = vi.spyOn(FarmService, 'updateAttendedHours').mockImplementation(async (h) => h)
  const vm = shallowMount(WorkingHoursSettings, { global: { plugins: [createVuetify()] } }).vm as any
  await flushPromises()
  return { vm, put }
}

it('gives a weekday its own hours, closes it, and puts the usual hours back', async () => {
  const { vm, put } = await open({ from: 7, to: 21, days: {}, daysOff: [] })
  expect(vm.kindOf('0')).toBe('usual')
  vm.setKind('6', 'other')
  await flushPromises()
  expect(put).toHaveBeenLastCalledWith({ from: 7, to: 21, days: { 6: { from: 7, to: 21 } }, daysOff: [] })
  vm.setKind('0', 'closed')
  await flushPromises()
  expect(put.mock.lastCall![0].days).toEqual({ 0: null, 6: { from: 7, to: 21 } })
  vm.setKind('6', 'usual')
  await flushPromises()
  expect(put.mock.lastCall![0].days).toEqual({ 0: null })
})

it('keeps one working day', async () => {
  const days = Object.fromEntries([1, 2, 3, 4, 5, 6].map((d) => [d, null]))
  const { vm, put } = await open({ from: 7, to: 21, days, daysOff: [] })
  vm.setKind('0', 'closed')
  expect(put).not.toHaveBeenCalled()
})

it('adds a day off once, and none that is over', async () => {
  const { vm, put } = await open({ from: 7, to: 21, days: {}, daysOff: ['2099-01-15'] })
  for (const day of ['2099-01-15', '2020-01-01', '']) {
    vm.newDay = day
    await vm.addDayOff()
  }
  expect(put).not.toHaveBeenCalled()
  vm.newDay = '2099-12-25'
  await vm.addDayOff()
  expect(put.mock.lastCall![0].daysOff).toEqual(['2099-01-15', '2099-12-25'])
})
