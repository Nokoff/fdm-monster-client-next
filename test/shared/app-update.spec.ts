import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAppUpdate } from '@/shared/app-update.composable'

const page = (script: string) => `<html><head><script type="module" crossorigin src="${script}"></script></head></html>`
const onReady = vi.fn()
let served: () => Promise<Response>
let update: ReturnType<typeof useAppUpdate>
let wrapper: ReturnType<typeof mount>

beforeEach(() => {
  vi.useFakeTimers()
  onReady.mockReset()
  document.head.innerHTML = '<script type="module" src="/assets/index-old.js"></script>'
  vi.stubGlobal('fetch', vi.fn(() => served()))
  wrapper = mount({ setup: () => ((update = useAppUpdate(onReady)), () => null) })
})
afterEach(() => {
  wrapper.unmount()
  document.head.innerHTML = ''
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
const nextCheck = async () => {
  await vi.advanceTimersByTimeAsync(5 * 60_000)
  await flushPromises()
}

it('notices a new build, and nothing else', async () => {
  served = async () => new Response(page('/assets/index-old.js'))
  await nextCheck()
  served = async () => new Response('<html>Sign in</html>')
  await nextCheck()
  served = async () => new Response(page('/assets/index-new.js'), { status: 502 })
  await nextCheck()
  served = async () => Promise.reject(new Error('restarting'))
  await nextCheck()
  expect(update.updateReady.value).toBe(false)
  expect(onReady).not.toHaveBeenCalled()

  served = async () => new Response(page('/assets/index-new.js'))
  await nextCheck()
  expect(update.updateReady.value).toBe(true)
  expect(onReady).toHaveBeenCalledTimes(1)
})
