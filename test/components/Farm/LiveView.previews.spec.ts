import { flushPromises, shallowMount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { ref } from 'vue'
import { createVuetify } from 'vuetify'
import { expect, it, vi } from 'vitest'
import { FarmService } from '@/backend/farm.service'
import { HeartfeltService, type HeartfeltOrder } from '@/backend/heartfelt.service'
import LiveView from '@/components/Farm/LiveView.vue'

vi.mock('@/queries/global-queue.query', () => ({
  useGlobalQueueQuery: () => ({ isSuccess: ref(false) })
}))

it('shows model previews without downloaded print files, including beyond the first 30 rows', async () => {
  const firstRefs = ['ORD-0061-1', 'ORD-0061-3', 'ORD-0061-4', 'ORD-0072-1']
  const extraRefs = Array.from({ length: 27 }, (_, index) => `ORD-0099-${index + 1}`)
  const refs = [...firstRefs, ...extraRefs]
  vi.spyOn(FarmService, 'listLive').mockResolvedValue([])
  vi.spyOn(FarmService, 'getPowerLossResume').mockRejectedValue(new Error())
  vi.spyOn(FarmService, 'getTangleResume').mockRejectedValue(new Error())
  vi.spyOn(FarmService, 'getAiDetection').mockResolvedValue({ printers: [] })
  vi.spyOn(HeartfeltService, 'orders').mockResolvedValue(refs.map((unitRef) => ({
    status: 'paid',
    number: unitRef.split('-')[1],
    units: [{
      ref: unitRef,
      stage: 'ready_for_print',
      fileState: unitRef === 'ORD-0061-3' ? 'not_approved' : 'none',
      fileStorageId: null,
      removed: false
    }]
  })) as HeartfeltOrder[])
  const preview = vi.spyOn(HeartfeltService, 'thumbnailUrl').mockImplementation(async (unitRef) => `blob:${unitRef}`)
  const revoke = vi.fn()
  vi.stubGlobal('URL', class extends URL {
    static revokeObjectURL = revoke
  })
  const wrapper = shallowMount(LiveView, {
    global: {
      plugins: [createPinia(), createVuetify()],
      mocks: { $router: { resolve: (path: string) => ({ href: path }) } },
      stubs: {
        LiveReadyQueue: false,
        VBtn: { template: '<button><slot /></button>' }
      }
    }
  })

  try {
    await flushPromises()
    for (const unitRef of firstRefs) {
      expect(wrapper.find(`img[src="blob:${unitRef}"]`).exists()).toBe(true)
    }
    expect(preview).toHaveBeenCalledTimes(10)

    const showAll = wrapper.findAll('button').find((button) => button.text() === 'Show all 31')
    expect(showAll).toBeDefined()
    await showAll!.trigger('click')
    await flushPromises()
    expect(wrapper.find('img[src="blob:ORD-0099-27"]').exists()).toBe(true)
    expect(preview).toHaveBeenCalledTimes(31)
  } finally {
    wrapper.unmount()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  }
})
