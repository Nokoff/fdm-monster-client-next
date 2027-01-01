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

  function mountAt(
    state: LivePrinter['state'],
    next: typeof suggestion | null,
    extra: { cameraSrc?: string; bedClear?: boolean; printerType?: number } = {}
  ) {
    return shallowMount(LivePrinterCard, {
      props: {
        printer: { ...printer, state, printerState: null, fileName: null, bedClear: extra.bedClear, printerType: extra.printerType ?? 1 } as LivePrinter,
        hasWaitingWork: false,
        alerts: [],
        density: 'standard',
        now: 0,
        cameraSrc: extra.cameraSrc ?? 'camera.jpg',
        cameraFailed: false,
        nextPrintsAvailable: true,
        suggestion: next,
        busy: false,
        downloading: false,
        canViewPrinter: true
      },
      global: { plugins: [createVuetify()], stubs: { LiveNextOverlay: false, VBtn: { template: '<button><slot /></button>' } } }
    })
  }

  it.each<[LivePrinter['state'], string, string]>([
    ['complete', 'Clear the bed and print this', ''],
    ['idle', 'Print this', 'camera.jpg']
  ])('replaces the picture with the next print of a %s printer', (state, action, cameraSrc) => {
    const wrapper = mountAt(state, suggestion, { cameraSrc })
    expect(wrapper.find('.lv-media').exists()).toBe(false)
    expect(wrapper.get('.lv-todo-action').text()).toBe(action)
    expect(wrapper.get('.lv-todo-name').text()).toBe('Sample Name')
    expect(wrapper.find('.lv-idle').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'LiveNextPrint' }).exists()).toBe(false)
  })

  it('keeps a finished printer\'s camera in view, with a see-through "Bed cleared" reminder', async () => {
    const wrapper = mountAt('complete', suggestion)
    expect(wrapper.get('.lv-media-img').attributes('src')).toBe('camera.jpg')
    expect(wrapper.get('.lv-clear-strip').text()).toContain('Clear the bed')
    // The next print's details move under the camera, without a second button
    expect(wrapper.get('.lv-todo-action').text()).toBe('Clear the bed and print this')
    expect(wrapper.find('.lv-todo-cleared').exists()).toBe(false)
    await wrapper.get('.lv-clear-strip-btn').trigger('click')
    expect(wrapper.emitted('bed-cleared')).toHaveLength(1)
  })

  it('offers "Bed cleared" on the next print when there is no camera', () => {
    const wrapper = mountAt('complete', suggestion, { cameraSrc: '' })
    expect(wrapper.find('.lv-clear-strip').exists()).toBe(false)
    expect(wrapper.find('.lv-todo-cleared').exists()).toBe(true)
  })

  it('treats a finished printer whose bed was marked clear as ready', () => {
    const wrapper = mountAt('complete', suggestion, { bedClear: true })
    expect(wrapper.find('.lv-clear-strip').exists()).toBe(false)
    expect(wrapper.get('.lv-todo-action').text()).toBe('Print this')
  })

  it('asks for the bed to be cleared after a cancelled print', async () => {
    const wrapper = mountAt('cancelled', suggestion)
    expect(wrapper.get('.lv-todo-action').text()).toBe('Clear the bed and print this')
    await wrapper.get('.lv-clear-strip-btn').trigger('click')
    expect(wrapper.emitted('bed-cleared')).toHaveLength(1)
  })

  it('lets a Bambu printer be freed after a failed print, which it reports until the next one', () => {
    const cleared = (printerType: number) =>
      mountAt('error', null, { printerType }).findAll('.lv-controls button').some((b) => b.text() === 'Bed cleared')
    expect(cleared(3)).toBe(true)
    expect(cleared(1)).toBe(false)
  })

  it('says under the next print how it does for the night', () => {
    const night = { ...suggestion, expectedEnd: new Date(3600_000).toISOString(), runsThroughNight: true }
    expect(mountAt('idle', night).get('.lv-todo-night').text()).toMatch(/^Runs through the night, done ~/)
    expect(mountAt('idle', suggestion).find('.lv-todo-night').exists()).toBe(false)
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
