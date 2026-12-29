import { shallowMount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { ref } from 'vue'
import { createVuetify } from 'vuetify'
import { expect, it, vi } from 'vitest'
import { FarmService } from '@/backend/farm.service'
import { HeartfeltService } from '@/backend/heartfelt.service'
import LiveView from '@/components/Farm/LiveView.vue'

vi.mock('@/queries/global-queue.query', () => ({
  useGlobalQueueQuery: () => ({ isSuccess: ref(false) })
}))

it('raises the server alert only when polls keep failing', async () => {
  vi.useFakeTimers()
  const poll = vi.spyOn(FarmService, 'listLive').mockResolvedValue([])
  vi.spyOn(FarmService, 'getPowerLossResume').mockRejectedValue(new Error())
  vi.spyOn(FarmService, 'getTangleResume').mockRejectedValue(new Error())
  vi.spyOn(FarmService, 'getLiveAlerts').mockRejectedValue(new Error())
  vi.spyOn(FarmService, 'getAiDetection').mockResolvedValue({ printers: [] })
  vi.spyOn(HeartfeltService, 'orders').mockResolvedValue([])
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const wrapper = shallowMount(LiveView, {
    global: {
      plugins: [createPinia(), createVuetify()],
      mocks: { $router: { resolve: (path: string) => ({ href: path }) } }
    }
  })
  const serverAlert = () => (wrapper.vm as any).allAlerts.find((a: { id: string }) => a.id === 'server')

  try {
    await vi.advanceTimersByTimeAsync(5_000)

    // One missed poll, then the server answers again
    poll.mockRejectedValueOnce(new Error())
    await vi.advanceTimersByTimeAsync(10_000)
    expect(serverAlert()).toBeUndefined()

    poll.mockRejectedValue(new Error())
    await vi.advanceTimersByTimeAsync(25_000)
    expect(serverAlert()).toBeUndefined()
    await vi.advanceTimersByTimeAsync(15_000)
    expect(serverAlert()?.title).toBe('Server not reachable')

    poll.mockResolvedValue([])
    await vi.advanceTimersByTimeAsync(5_000)
    expect(serverAlert()).toBeUndefined()
  } finally {
    wrapper.unmount()
    vi.useRealTimers()
    vi.restoreAllMocks()
  }
})
