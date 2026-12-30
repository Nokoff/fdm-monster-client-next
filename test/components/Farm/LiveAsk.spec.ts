import { flushPromises, shallowMount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FarmAiService } from '@/backend/farm-ai.service'
import LiveAsk from '@/components/Farm/live/LiveAsk.vue'

const mountAsk = async () => {
  const wrapper = shallowMount(LiveAsk, { global: { stubs: { VMenu: { template: '<div class="menu"><slot /></div>' }, VCard: { template: '<div><slot /></div>' } } } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.spyOn(FarmAiService, 'status').mockResolvedValue({ configured: true, limit: 30, left: 29 })
})
afterEach(() => vi.restoreAllMocks())

it('shows nothing without a key on the server, or when the server refuses', async () => {
  vi.spyOn(FarmAiService, 'status').mockResolvedValue({ configured: false, limit: 30, left: 30 })
  expect((await mountAsk()).find('.menu').exists()).toBe(false)
  vi.spyOn(FarmAiService, 'status').mockRejectedValue(new Error())
  expect((await mountAsk()).find('.menu').exists()).toBe(false)
})

it('shows the answer as plain text and sends the conversation along', async () => {
  const send = vi.spyOn(FarmAiService, 'ask').mockResolvedValue({ answer: '<b>Clear P1</b>', left: 28 })
  const wrapper = await mountAsk()
  const vm = wrapper.vm as any
  await vm.ask(' What first? ')
  await flushPromises()
  expect(send).toHaveBeenCalledWith('What first?', [])
  expect(wrapper.find('.la-answer').text()).toBe('<b>Clear P1</b>')
  await vm.ask('And then?')
  expect(send).toHaveBeenLastCalledWith('And then?', [{ question: 'What first?', answer: '<b>Clear P1</b>' }])
})

it('says why there is no answer and keeps the question to send again', async () => {
  vi.spyOn(FarmAiService, 'ask').mockResolvedValue({ error: 'Out of credit' })
  const wrapper = await mountAsk()
  const vm = wrapper.vm as any
  await vm.ask('What first?')
  await flushPromises()
  expect(wrapper.find('.la-error').text()).toBe('Out of credit')
  expect(vm.draft).toBe('What first?')
  expect(vm.turns).toEqual([])
})
