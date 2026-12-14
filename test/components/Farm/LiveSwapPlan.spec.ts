import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import { describe, expect, it } from 'vitest'
import type { NextPrintSuggestion } from '@/backend/heartfelt.service'
import LiveSwapPlan from '@/components/Farm/live/LiveSwapPlan.vue'

// Made-up colours
const suggestion = {
  ref: 'ORD-1-1',
  orderNumber: '1',
  customerName: 'Sample Customer',
  itemName: 'Custom figurine',
  shipBy: null,
  operationsUrl: null,
  needsSlicing: true,
  matchedColours: 2,
  neededColours: 3,
  colours: 3,
  missing: [{ color: '#E53935', type: 'PLA', paletteName: 'Red' }],
  modelColours: [
    { color: '#FFFFFF', type: 'PLA', paletteName: 'White' },
    { color: '#E53935', type: 'PLA', paletteName: 'Red' },
    { color: '#000000', type: 'PLA', paletteName: 'Black' }
  ],
  coloursChecked: true,
  slots: [
    { label: 'T0', color: '#FFFFFF', type: 'PLA', loaded: true, action: 'keep', want: { color: '#FFFFFF', type: 'PLA', paletteName: 'White' } },
    { label: 'T1', color: '#2D9E59', type: 'PLA', loaded: true, action: 'swap', want: { color: '#E53935', type: 'PLA', paletteName: 'Red' } },
    { label: 'T2', color: '#000000', type: 'PLA', loaded: true, action: 'keep', want: { color: '#000000', type: 'PLA', paletteName: 'Black' } },
    { label: 'T3', color: null, type: null, loaded: false, action: 'free', want: null }
  ]
} as NextPrintSuggestion

const vuetify = createVuetify({ components })

describe('LiveSwapPlan', () => {
  it('names each colour on the card, not only on hover', () => {
    const w = mount(LiveSwapPlan, { props: { suggestion, filaments: [] }, global: { plugins: [vuetify] } })
    expect(w.get('.lv-swap-model').text()).toContain('White')
    expect(w.findAll('.lv-swap-pair')[1].text()).toMatch(/Red\s*T1\s*Green/)
    // A slot that already holds its colour is not named twice
    expect(w.findAll('.lv-swap-pair')[0].text()).toMatch(/White\s*T0\s*loaded/)
  })

  it('shows the model colours and the slots the print uses, marking the swap', () => {
    const w = mount(LiveSwapPlan, { props: { suggestion, filaments: [] }, global: { plugins: [vuetify] } })
    expect(w.findAll('.lv-swap-model .lv-swap-sw')).toHaveLength(3)
    expect(w.findAll('.lv-swap-slot').map((s) => s.classes().find((c) => c.startsWith('is-')))).toEqual([
      'is-keep',
      'is-swap',
      'is-keep'
    ])
    expect(w.findAll('.lv-swap-pair')[1].attributes('title')).toContain('load Red')
    expect(w.text()).not.toContain('no swaps')
    expect(w.find('.lv-swap-actions').exists()).toBe(false)
  })

  it('shows only the used slot and "no swaps" when everything is loaded', () => {
    const slots = [
      { label: 'AMS 1·1', color: '#E53935', type: 'PLA', loaded: true, action: 'free', want: null },
      { label: 'AMS 1·2', color: null, type: null, loaded: false, action: 'free', want: null },
      { label: 'AMS 2·3', color: '#FFFFFF', type: 'PLA', loaded: true, action: 'keep', want: { color: '#FFFFFF', type: 'PLA', paletteName: 'White' } }
    ] as NextPrintSuggestion['slots']
    const w = mount(LiveSwapPlan, {
      props: { suggestion: { ...suggestion, modelColours: [suggestion.modelColours![0]], slots }, filaments: [] },
      global: { plugins: [vuetify] }
    })
    expect(w.findAll('.lv-swap-slot .lv-swap-label').map((s) => s.text())).toEqual(['AMS 2·3'])
    expect(w.get('.lv-swap-slot').classes()).toContain('is-keep')
    expect(w.get('.lv-swap-heads').text()).toMatch(/Model\s*Printer/)
    expect(w.text()).toContain('no swaps')
  })

  it('unloads the slots to swap after a confirm', async () => {
    const w = mount(LiveSwapPlan, { props: { suggestion, filaments: [], canUnload: true }, global: { plugins: [vuetify] } })
    expect(w.get('.lv-swap-actions').text()).toContain('Unload T1 for swap')
    await w.get('.lv-swap-actions button').trigger('click')
    expect(w.get('.lv-swap-actions').text()).toContain('Heat and unload T1?')
    await w.findAll('.lv-swap-actions button')[0].trigger('click')
    expect(w.emitted('unload')).toEqual([[[1]]])
  })

  it('shows what is loaded when the swaps are not known yet', () => {
    const w = mount(LiveSwapPlan, {
      props: {
        suggestion: { ...suggestion, slots: [], coloursChecked: false },
        filaments: [
          { label: 'T0', color: '#FFFFFF', type: 'PLA', name: null, loaded: true, active: false, inNozzle: false, remainingPercent: null },
          { label: 'T1', color: null, type: null, name: null, loaded: false, active: false, inNozzle: false, remainingPercent: null }
        ],
        canUnload: true
      },
      global: { plugins: [vuetify] }
    })
    expect(w.findAll('.lv-swap-slot')).toHaveLength(1)
    expect(w.text()).toContain('swaps known once sliced')
    expect(w.find('.lv-swap-actions').exists()).toBe(false)
  })
})
