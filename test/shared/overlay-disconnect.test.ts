import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it } from 'vitest'
import { useOverlayStore } from '@/store/overlay.store'

beforeEach(() => setActivePinia(createPinia()))

it('keeps a page that handles a lost connection itself, and covers the others', () => {
  const store = useOverlayStore()
  store.hideOverlay()
  store.pageHandlesDisconnect = true
  store.setServerDisconnected(true)
  expect(store).toMatchObject({ overlay: false, serverDisconnected: true })

  store.pageHandlesDisconnect = false
  store.setServerDisconnected(true)
  expect(store.overlay).toBe(true)
})

it('says so when the server is already away while the page loads', () => {
  const store = useOverlayStore()
  store.pageHandlesDisconnect = true
  store.setServerDisconnected(true)
  expect(store).toMatchObject({ overlay: true, loading: false, serverDisconnected: true })
})
