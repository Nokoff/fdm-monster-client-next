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

  it('places the linked order and ETA inside the viewport', async () => {
    const wrapper = mount()
    const order = { orderNumber: '61', units: [{ ref: 'ORD-61-1', operationsUrl: '/orders/61' }] }
    await wrapper.setProps({ printer: { ...printer, order } as unknown as LivePrinter })
    expect(wrapper.get('.lv-media a.lv-order').attributes('href')).toBe('/orders/61')
    expect(wrapper.get('.lv-media .lv-eta').text()).toMatch(/^ETA .+/)
    expect(wrapper.find('.lv-head .lv-order').exists()).toBe(false)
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

describe('LivePrinterCard next-print overlay', () => {
  const suggestion = {
    ref: 'ORD-61-1',
    orderNumber: '61',
    customerName: 'Sample Customer',
    itemName: 'Custom figurine',
    engraving: 'Sample Name',
    shipBy: null,
    operationsUrl: null,
    needsSlicing: false,
    matchedColours: 1,
    neededColours: 1,
    colours: 1,
    missing: []
  }

  function mountAt(state: LivePrinter['state'], next: typeof suggestion | null) {
    return shallowMount(LivePrinterCard, {
      props: {
        printer: { ...printer, state, printerState: null, fileName: null } as LivePrinter,
        hasWaitingWork: false,
        alerts: [],
        density: 'standard',
        now: 0,
        cameraSrc: 'camera.jpg',
        cameraFailed: false,
        nextPrintsAvailable: true,
        suggestion: next,
        busy: false,
        downloading: false,
        canViewPrinter: true
      },
      global: { plugins: [createVuetify()], stubs: { LiveNextOverlay: false } }
    })
  }

  it.each<[LivePrinter['state'], string]>([
    ['complete', 'Clear the bed and print this'],
    ['idle', 'Print this']
  ])('replaces the camera with the next print of a %s printer', (state, action) => {
    const wrapper = mountAt(state, suggestion)
    expect(wrapper.find('.lv-media').exists()).toBe(false)
    expect(wrapper.get('.lv-todo-action').text()).toBe(action)
    expect(wrapper.get('.lv-todo-name').text()).toBe('Sample Name')
    expect(wrapper.find('.lv-idle').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'LiveNextPrint' }).exists()).toBe(false)
  })

  it('keeps a printing card as it was', () => {
    const wrapper = mountAt('printing', suggestion)
    expect(wrapper.find('.lv-todo').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'LiveNextPrint' }).exists()).toBe(true)
  })

  it('shows no overlay on an idle printer with nothing to print', () => {
    const wrapper = mountAt('idle', null)
    expect(wrapper.find('.lv-todo').exists()).toBe(false)
    expect(wrapper.get('.lv-idle').text()).toBe('Available for a job')
  })
})

describe('LivePrinterCard printing label', () => {
  const fileName = '0007 - 1. Sample. FINAL_PLA_1h00m.gcode'

  function labelFor(order: object | null) {
    const wrapper = shallowMount(LivePrinterCard, {
      props: {
        printer: { ...printer, fileName, order } as unknown as LivePrinter,
        hasWaitingWork: false,
        alerts: [],
        density: 'standard',
        now: 0,
        cameraSrc: 'camera.jpg',
        cameraFailed: false,
        nextPrintsAvailable: false,
        suggestion: null,
        busy: false,
        downloading: false,
        canViewPrinter: true
      },
      global: { plugins: [createVuetify()] }
    })
    return wrapper.get('.lv-file-name')
  }

  it('shows the base engraving, with the file name in the tooltip', () => {
    const units = [{ ref: 'ORD-0007-1', engraving: 'Sample Name', personalisation: null }]
    const label = labelFor({ orderNumber: '0007', customerName: 'Sample Customer', units })
    expect(label.text()).toBe('Sample Name')
    expect(label.attributes('title')).toBe(`Sample Name\n${fileName}`)
  })

  it('shows the file name when no order matched', () => {
    const label = labelFor(null)
    expect(label.text()).toBe('0007 - 1. Sample. FINAL_PLA_1h00m')
    expect(label.attributes('title')).toBe(fileName)
  })
})
