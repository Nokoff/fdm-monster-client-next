import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { CameraStreamService } from '@/backend/camera-stream.service'
import { socketState } from '@/shared/socketio.service'
import { useCameraStills } from '@/shared/camera-stills.composable'

vi.mock('@/shared/http-client', () => ({ getBaseUri: async () => 'http://farm' }))

function mountStills() {
  let stills!: ReturnType<typeof useCameraStills>
  const wrapper = mount(
    defineComponent({
      setup() {
        stills = useCameraStills()
        return () => h('div')
      }
    })
  )
  return { wrapper, stills }
}

const picture = () => ({ ok: true, status: 200, blob: async () => new Blob(['x']) })

describe('useCameraStills', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.useFakeTimers()
    fetchMock = vi.fn(async () => picture())
    vi.stubGlobal('fetch', fetchMock)
    let n = 0
    URL.createObjectURL = vi.fn(() => `blob:${++n}`)
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(CameraStreamService, 'getCameraTicket').mockImplementation(
      async (id) => ({ snapshotUrl: `/snapshot/${id}` }) as any
    )
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('asks for at most two pictures at a time', async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}))
    const { wrapper, stills } = mountStills()
    stills.watchCameras([1, 2, 3, 4, 5])
    await vi.advanceTimersByTimeAsync(5000)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('marks a silent camera down, keeps trying, and recovers', async () => {
    fetchMock.mockImplementation(async () => ({ ok: false, status: 500 }))
    const { wrapper, stills } = mountStills()
    stills.watchCameras([1])
    await vi.advanceTimersByTimeAsync(5000)
    expect(stills.down.value[1]).toBe(true)
    const tries = fetchMock.mock.calls.length
    fetchMock.mockImplementation(async () => picture())
    await vi.advanceTimersByTimeAsync(31_000)
    expect(fetchMock.mock.calls.length).toBeGreaterThan(tries)
    expect(stills.down.value[1]).toBeUndefined()
    expect(stills.frames.value[1]).toMatch(/^blob:/)
    wrapper.unmount()
  })

  it('keeps the last picture while the server is away and carries on at once when it is back', async () => {
    Object.assign(socketState, { setup: true, connected: true })
    const { wrapper, stills } = mountStills()
    try {
      stills.watchCameras([1])
      await vi.advanceTimersByTimeAsync(2000)
      // The last request fails with the connection, before the page knows it is gone
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
      await vi.advanceTimersByTimeAsync(2000)
      socketState.connected = false
      await vi.advanceTimersByTimeAsync(20_000)
      expect(stills.down.value[1]).toBeUndefined()
      expect(stills.frames.value[1]).toMatch(/^blob:/)

      const before = vi.mocked(URL.createObjectURL).mock.calls.length
      fetchMock.mockImplementation(async () => picture())
      socketState.connected = true
      await vi.advanceTimersByTimeAsync(500)
      expect(vi.mocked(URL.createObjectURL).mock.calls.length).toBeGreaterThan(before)
    } finally {
      Object.assign(socketState, { setup: false, connected: false })
      wrapper.unmount()
    }
  })

  it('rests while the tab is hidden and forgets cameras that go', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    const { wrapper, stills } = mountStills()
    stills.watchCameras([1])
    await vi.advanceTimersByTimeAsync(5000)
    expect(fetchMock).not.toHaveBeenCalled()
    visibility.mockReturnValue('visible')
    await vi.advanceTimersByTimeAsync(500)
    expect(stills.frames.value[1]).toBeDefined()
    stills.watchCameras([])
    expect(stills.frames.value[1]).toBeUndefined()
    wrapper.unmount()
  })
})
