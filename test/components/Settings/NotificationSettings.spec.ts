import { flushPromises, shallowMount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { FarmService } from '@/backend/farm.service'
import { NotificationService } from '@/backend/notification.service'
import NotificationSettings from '@/components/Settings/NotificationSettings.vue'

vi.mock('@/store/profile.store', () => ({ useProfileStore: () => ({ isAdmin: true, getProfile: async () => undefined }) }))
vi.mock('@/shared/snackbar.composable', () => ({ useSnackbar: () => ({ info: vi.fn(), error: vi.fn() }) }))

it('shows and saves the reminder time, but not a wrong one', async () => {
  for (const key of ['list', 'listChannels', 'events', 'listEvents'] as const) {
    if (key in NotificationService) vi.spyOn(NotificationService as any, key).mockResolvedValue([])
  }
  vi.spyOn(FarmService, 'getLiveAlerts').mockResolvedValue({
    alerts: [],
    settings: { lowUseBelow: 50, lowUseMinutes: 10, remindMinutes: 30 }
  })
  const save = vi.spyOn(FarmService, 'setLiveAlertSettings').mockResolvedValue({} as never)
  const slot = { template: '<div><slot /></div>' }
  const field = {
    props: ['modelValue'],
    template:
      '<input type="number" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value === \'\' ? \'\' : Number($event.target.value))">'
  }
  const wrapper = shallowMount(NotificationSettings, {
    global: { stubs: { VCard: slot, VCardText: slot, SettingSection: slot, VTextField: field } }
  })
  await flushPromises()
  const input = wrapper.find('input')
  expect((input.element as HTMLInputElement).value).toBe('30')
  await input.setValue('45')
  await input.trigger('change')
  await flushPromises()
  expect(save).toHaveBeenLastCalledWith({ remindMinutes: 45 })
  const calls = save.mock.calls.length
  await input.setValue('')
  await input.trigger('change')
  await flushPromises()
  expect(save).toHaveBeenCalledTimes(calls)
})
