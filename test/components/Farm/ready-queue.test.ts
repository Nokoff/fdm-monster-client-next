import { describe, expect, it } from 'vitest'
import type { HeartfeltOrder, HeartfeltUnit } from '@/backend/heartfelt.service'
import { notReadyQueue, readyQueue, startByCountdown } from '@/components/Farm/live/live-model'

// Made-up orders only
function unit(ref: string, over: Partial<HeartfeltUnit> = {}): HeartfeltUnit {
  return {
    ref,
    labelSeq: Number(ref.split('-').pop()),
    stage: 'ready_for_print',
    removed: false,
    fileState: 'ready',
    fileStorageId: 'f1',
    printFile: { name: 'x.gcode.3mf', version: 1, approved: true, kind: 'sliced', printer_model: 'Test Printer' },
    filaments: [],
    printerModel: 'Test Printer',
    jobStatus: null,
    printStatus: null,
    itemName: 'Figurine',
    operationsUrl: null,
    ...over
  } as HeartfeltUnit
}

function order(number: string, units: HeartfeltUnit[], over: Partial<HeartfeltOrder> = {}): HeartfeltOrder {
  return {
    id: `o_${number}`,
    number,
    status: 'paid',
    customerName: 'Test Customer',
    paidAt: '2026-12-01T08:00:00Z',
    shipBy: '2026-12-20',
    priority: 'standard',
    units,
    ...over
  } as HeartfeltOrder
}

describe('readyQueue', () => {
  it('lists a failed print as a reprint while the website still has it at Printing', () => {
    const q = readyQueue(
      [order('0001', [
        unit('ORD-0001-1', { stage: 'printing', printStatus: 'failed' }),
        unit('ORD-0001-2', { stage: 'printing', printStatus: 'printing' })
      ])],
      new Set()
    )
    expect(q.map((e) => [e.ref, e.reprint])).toEqual([['ORD-0001-1', true]])
  })

  it('puts express first, then earliest ship-by, then paid first, then unit order', () => {
    const q = readyQueue(
      [
        order('0001', [unit('ORD-0001-2'), unit('ORD-0001-1')], { shipBy: '2026-12-15' }),
        order('0002', [unit('ORD-0002-1')], { shipBy: '2026-12-25', priority: 'express' }),
        order('0003', [unit('ORD-0003-1')], { shipBy: '2026-12-15', paidAt: '2026-11-30T08:00:00Z' })
      ],
      new Set()
    )
    expect(q.map((e) => e.ref)).toEqual(['ORD-0002-1', 'ORD-0003-1', 'ORD-0001-1', 'ORD-0001-2'])
    expect(q[0].express).toBe(true)
  })

  it('leaves out units not ready, printed, queued, on a printer, removed or in cancelled orders', () => {
    const q = readyQueue(
      [
        order('0001', [
          unit('ORD-0001-1', { stage: 'awaiting_approval' }),
          unit('ORD-0001-2', { printStatus: 'printed' }),
          unit('ORD-0001-3', { jobStatus: 'QUEUED' }),
          unit('ORD-0001-4'),
          unit('ORD-0001-5', { removed: true }),
          unit('ORD-0001-6', {
            printStatus: 'failed',
            route: { colours: 3, label: 'Snapmaker U1', problem: null }
          }),
          unit('ORD-0001-7', { fileState: 'pending', fileStorageId: null })
        ]),
        order('0002', [unit('ORD-0002-1')], { status: 'cancelled' })
      ],
      new Set(['ORD-0001-4'])
    )
    expect(q[0]).toMatchObject({ goesTo: 'Snapmaker U1', routeProblem: null, colours: 3 })
    expect(q.map((e) => [e.ref, e.reprint, e.fileReady])).toEqual([
      ['ORD-0001-6', true, true],
      ['ORD-0001-7', false, false]
    ])
  })

  it('includes units at Print Fix in their place in line, even if the broken file was printed', () => {
    const q = readyQueue(
      [
        order('0001', [
          unit('ORD-0001-1', { stage: 'print_fix', fileState: 'print_fix', printStatus: 'printed' }),
          unit('ORD-0001-2'),
          unit('ORD-0001-3', { stage: 'print_fix', fileState: 'print_fix', printStatus: 'printing' }),
          unit('ORD-0001-4', { stage: 'print_fix', fileState: 'print_fix', printStatus: 'failed' })
        ])
      ],
      new Set()
    )
    expect(q.map((e) => [e.ref, e.printFix, e.reprint, e.fileReady])).toEqual([
      ['ORD-0001-1', true, false, false],
      ['ORD-0001-2', false, false, true],
      ['ORD-0001-4', true, false, false]
    ])
  })

  it('keeps the printer a unit was sent to from the slicer, in its place in line', () => {
    const q = readyQueue([order('0001', [unit('ORD-0001-1', { sentToPrinterId: 4 }), unit('ORD-0001-2')])], new Set())
    expect(q.map((e) => [e.ref, e.sentToPrinterId])).toEqual([
      ['ORD-0001-1', 4],
      ['ORD-0001-2', null]
    ])
  })
})

describe('notReadyQueue', () => {
  it('lists paid units before Ready to Print, nearest to ready first, then by priority', () => {
    const q = notReadyQueue(
      [
        order('0001', [
          unit('ORD-0001-1', { stage: 'awaiting_design' }),
          unit('ORD-0001-2', { stage: 'awaiting_print_approval' }),
          unit('ORD-0001-3'),
          unit('ORD-0001-4', { stage: 'print_fix' })
        ]),
        order('0002', [unit('ORD-0002-1', { stage: 'awaiting_design' })], { priority: 'express' }),
        order('0003', [unit('ORD-0003-1', { stage: 'print_prep' })])
      ],
      new Set()
    )
    expect(q.map((e) => e.ref)).toEqual(['ORD-0001-2', 'ORD-0003-1', 'ORD-0002-1', 'ORD-0001-1'])
    expect(q[0].stageLabel).toBe('Print check')
  })

  it('leaves out units printed early, queued, on a printer, removed or in cancelled orders', () => {
    const q = notReadyQueue(
      [
        order('0001', [
          unit('ORD-0001-1', { stage: 'print_prep', printStatus: 'printed' }),
          unit('ORD-0001-2', { stage: 'print_prep', jobStatus: 'PRINTING' }),
          unit('ORD-0001-3', { stage: 'print_prep' }),
          unit('ORD-0001-4', { stage: 'print_prep', removed: true }),
          unit('ORD-0001-5', { stage: 'design_approved' })
        ]),
        order('0002', [unit('ORD-0002-1', { stage: 'print_prep' })], { status: 'cancelled' })
      ],
      new Set(['ORD-0001-3'])
    )
    expect(q.map((e) => e.ref)).toEqual(['ORD-0001-5'])
  })
})

describe('startByCountdown', () => {
  // Local time, like the page: the ship-by day starts at local midnight
  const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime()

  it('counts down to the ship-by day less the print time', () => {
    // Ship by 20 Dec, 12h print: must start by 19 Dec 12:00
    const c = startByCountdown('2026-12-20', 12 * 3600, 'average', at(2026, 12, 17, 9, 30))
    expect(c).toMatchObject({ text: 'Start in 2d 2h', tone: null, late: false })
    expect(c!.title).toContain('average of recent figurine prints')
  })

  it('says when the slicer time was corrected, and by how much', () => {
    const title = (factor: number | null) =>
      startByCountdown('2026-12-20', 12 * 3600, 'file', at(2026, 12, 17), factor)!.title
    expect(title(1.2)).toContain('took 20% longer')
    expect(title(1.2)).toContain('of 10h 0m')
    expect(title(0.8)).toContain('took 20% shorter')
    for (const none of [1, null]) expect(title(none)).toMatch(/slicer time\.$/)
  })

  it('turns amber inside the last day and red once the start time has passed', () => {
    expect(startByCountdown('2026-12-20', 12 * 3600, 'file', at(2026, 12, 19, 7, 15))).toMatchObject({
      text: 'Start in 4h 45m',
      tone: 'amber'
    })
    expect(startByCountdown('2026-12-20', 12 * 3600, 'file', at(2026, 12, 19, 15))).toMatchObject({
      text: '3h 0m late to start',
      tone: 'red',
      late: true
    })
  })

  it('shows nothing without a ship-by date or a print time', () => {
    expect(startByCountdown(null, 3600, 'file', Date.now())).toBeNull()
    expect(startByCountdown('2026-12-20', null, null, Date.now())).toBeNull()
  })
})
