import { shallowMount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { describe, expect, it } from 'vitest'
import type { LivePrinter } from '@/backend/farm.service'
import LivePrinterCard from '@/components/Farm/live/LivePrinterCard.vue'

const printer = {
  printerId: 1,
  name: 'Test printer',
  printerType: 1,
  enabled: true,
  online: true,
  state: 'printing',
  printerState: 'printing',
  fileName: 'figurine.gcode',
  camera: { id: 1 },
  progress: 40,
  remainingSeconds: 600,
  elapsedSeconds: 400,
  layer: 10,
  totalLayers: 100,
  temperatures: [],
  filaments: []
} as unknown as LivePrinter

function mount(extra: { cameraSrc?: string; cameraFailed?: boolean } = {}) {
  return shallowMount(LivePrinterCard, {
    props: {
      printer,
      hasWaitingWork: false,
      alerts: [],
      density: 'standard',
      layout: 'grid',
      now: 0,
      cameraSrc: 'camera.jpg',
      cameraFailed: false,
      thumbnail: 'preview.png',
      nextPrintsAvailable: false,
      suggestion: null,
      busy: false,
      downloading: false,
      canViewPrinter: true,
      ...extra
    },
    global: { plugins: [createVuetify()] }
  })
}

describe('LivePrinterCard picture', () => {
  it('shows the camera on a standard card, with the model preview beside the file name', () => {
    const wrapper = mount()
    expect(wrapper.get('.lv-media-img').attributes('src')).toBe('camera.jpg')
    expect(wrapper.get('.lv-file-thumb').attributes('src')).toBe('preview.png')
    expect(wrapper.get('.lv-cam-chip').text()).toBe('Camera')
  })

  it.each([
    ['there is no camera', { cameraSrc: '' }],
    ['the camera stopped responding', { cameraFailed: true }]
  ])('falls back to the model preview when %s', (_, extra) => {
    const wrapper = mount(extra)
    expect(wrapper.get('.lv-media-img').attributes('src')).toBe('preview.png')
    expect(wrapper.find('.lv-file-thumb').exists()).toBe(false)
  })
})
