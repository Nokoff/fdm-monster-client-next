import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { type Assembly, HeartfeltService, type UnitChecklist } from '@/backend/heartfelt.service'
import LiveAssembly from '@/components/Farm/live/LiveAssembly.vue'
import LiveChecklist from '@/components/Farm/live/LiveChecklist.vue'
import { readinessOf } from '@/components/Farm/live/live-model'

// Made-up orders only
const assembly: Assembly = {
  ready: [
    {
      orderNumber: '0001',
      customerName: 'Sample C',
      shipBy: null,
      express: true,
      since: null,
      units: [{ ref: 'ORD-0001-1', name: 'Bobble', stage: 'qa', operationsUrl: 'https://shop.test/1' }]
    }
  ],
  bases: [
    {
      ref: 'ORD-0002-1',
      orderNumber: '0002',
      customerName: 'Test D',
      shipBy: null,
      express: false,
      engraving: null,
      state: 'failed',
      printerId: 1,
      fileName: 'BASE ORD-0002-1'
    }
  ]
}
const plain = { template: '<div><slot name="activator" :props="{}" /><slot /></div>' }
const button = { template: '<button><slot /></button>' }
const stubs = {
  VMenu: plain,
  VCard: plain,
  VCardTitle: plain,
  VCardText: plain,
  VCardActions: plain,
  VSpacer: true,
  VProgressLinear: true,
  VBtn: button,
  VCheckbox: {
    props: ['label', 'modelValue'],
    emits: ['update:modelValue'],
    template: '<button class="check" @click="$emit(\'update:modelValue\')">{{ modelValue ? "x" : "o" }} {{ label }}</button>'
  },
  VTextarea: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<textarea :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />'
  },
  VDialog: {
    emits: ['update:modelValue'],
    template: '<div><button class="open" @click="$emit(\'update:modelValue\', true)" /><slot /></div>'
  }
}

afterEach(() => vi.restoreAllMocks())

it('lists the orders to put together, and a base can be marked printed', async () => {
  const load = vi.spyOn(HeartfeltService, 'assembly').mockResolvedValue(assembly)
  const save = vi.spyOn(HeartfeltService, 'setBaseStatus').mockResolvedValue(undefined as never)
  const wrapper = mount(LiveAssembly, { props: { printers: [{ printerId: 1, name: 'P1' }] }, global: { stubs } })
  await flushPromises()
  expect(wrapper.text()).toContain('Assembly (1)')
  expect(wrapper.text()).toContain('#0001 Sample C · express')
  expect(wrapper.get('a').attributes('href')).toBe('https://shop.test/1')
  expect(wrapper.text()).toContain('BASE ORD-0002-1')
  expect(wrapper.text()).toContain('The last print failed')

  load.mockResolvedValue({ ready: [], bases: [] })
  await wrapper.findAll('button').find((b) => b.text() === 'Mark printed')!.trigger('click')
  await flushPromises()
  expect(save).toHaveBeenCalledWith('ORD-0002-1', 'printed')
  expect(wrapper.find('button').exists()).toBe(false)
  wrapper.unmount()
})

it('ticks and changes the checks of a product, beside the list from the website', async () => {
  const list: UnitChecklist = {
    ref: 'ORD-0001-1',
    product: 'Bobble',
    checks: ['Brim', 'Supports'],
    done: ['Brim'],
    doneBy: null,
    doneAt: null,
    website: { enabled: true, checks: [{ text: 'The base is flat', help: null }] }
  }
  vi.spyOn(HeartfeltService, 'checklist').mockResolvedValue(list)
  const tick = vi.spyOn(HeartfeltService, 'setChecksDone').mockResolvedValue({ ...list, done: list.checks! })
  const change = vi.spyOn(HeartfeltService, 'setProductChecks').mockResolvedValue({ ...list, checks: ['Glue'], done: [] })
  const wrapper = mount(LiveChecklist, { props: { unitRef: 'ORD-0001-1' }, global: { stubs } })
  await wrapper.get('.open').trigger('click')
  await flushPromises()
  const checks = () => wrapper.findAll('.check').map((c) => c.text())
  expect(checks()).toEqual(['x Brim', 'o Supports'])
  expect(wrapper.text()).toContain('The base is flat')

  await wrapper.findAll('.check')[1].trigger('click')
  await flushPromises()
  expect(tick).toHaveBeenCalledWith('ORD-0001-1', ['Brim', 'Supports'])
  expect(checks()).toEqual(['x Brim', 'x Supports'])

  await wrapper.findAll('button').find((b) => b.text() === 'Change the checks')!.trigger('click')
  await wrapper.get('textarea').setValue(' Glue \n\n')
  await wrapper.findAll('button').find((b) => b.text() === 'Save')!.trigger('click')
  await flushPromises()
  expect(change).toHaveBeenCalledWith('ORD-0001-1', ['Glue'])
  expect(checks()).toEqual(['o Glue'])
})

it('does not call a print ready while its product has checks to tick', () => {
  const s = { needsSlicing: false, missing: [], colours: 1, neededColours: 1 }
  expect(readinessOf(s as never).map((b) => b.key)).toEqual(['ready'])
  expect(readinessOf({ ...s, checks: ['Brim'] } as never)).toEqual([])
})
