import { describe, expect, it } from 'vitest'
import type { HeartfeltOrder, HeartfeltUnit } from '@/backend/heartfelt.service'
import { EARLY_STAGES, STAGES, stageLabel } from '@/components/Farm/heartfelt-stages'
import { readyQueue } from '@/components/Farm/live/live-model'

describe('website stages', () => {
  it('shows print_prep as Preparing Print File, between design approval and the final print check', () => {
    expect(stageLabel('print_prep')).toBe('Preparing Print File')
    const order = Object.keys(STAGES)
    expect(order.indexOf('design_approved')).toBe(order.indexOf('print_prep') - 1)
    expect(order.indexOf('awaiting_print_approval')).toBe(order.indexOf('print_prep') + 1)
  })

  it('lets managers print print_prep units early, like design_approved and awaiting_print_approval', () => {
    expect(EARLY_STAGES).toEqual(['design_approved', 'print_prep', 'awaiting_print_approval'])
    expect(EARLY_STAGES).not.toContain('ready_for_print')
  })

  it('keeps print_prep units out of the ready queue: not printable yet', () => {
    // Made-up order
    const unit = {
      ref: 'ORD-0001-1',
      labelSeq: 1,
      stage: 'print_prep',
      removed: false,
      fileState: 'ready',
      fileStorageId: 'f1',
      printFile: { name: 'x.gcode.3mf', version: 1, approved: false, kind: 'sliced', printer_model: 'Test Printer' },
      filaments: [],
      printerModel: 'Test Printer',
      jobStatus: null,
      printStatus: null
    } as unknown as HeartfeltUnit
    const order = {
      id: 'o_0001',
      number: '0001',
      status: 'paid',
      shipBy: '2026-12-20',
      units: [unit]
    } as unknown as HeartfeltOrder
    expect(readyQueue([order], new Set())).toEqual([])
  })

  it('shows a stage it does not know by its raw name', () => {
    expect(stageLabel('some_future_stage')).toBe('some_future_stage')
  })
})
