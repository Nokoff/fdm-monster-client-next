import { describe, expect, it } from 'vitest'
import type { LiveFilamentSlot, LivePrinter } from '@/backend/farm.service'
import type { FileOrderMatch, NextPrintSuggestion, OrderRisk } from '@/backend/heartfelt.service'
import { alertsOf, atRiskAlert, atRiskId, displayStatus, duration, heldAlerts, lastPrintText, noSpoolInNozzle, printingName, needsSomeoneNow, nightText, readinessOf, shipByText, shortageTexts, shownSlots, turnaroundPriority } from '@/components/Farm/live/live-model'

// Made-up units and printers only

const next = (needsSlicing: boolean) => ({ ref: 'ORD-0001-2', orderNumber: '0001', needsSlicing })

describe('turnaroundPriority', () => {
  it('says nothing when no work is waiting and the printer has no next unit', () => {
    expect(turnaroundPriority('complete', false)).toBeUndefined()
    expect(turnaroundPriority('idle', false)).toBeUndefined()
  })

  it('says nothing for a printing printer', () => {
    expect(turnaroundPriority('printing', true, next(false), 3)).toBeUndefined()
  })

  it('names the next unit on a finished printer, in orange rather than red', () => {
    expect(turnaroundPriority('complete', true, next(true), 4)).toEqual({
      tone: 'orange',
      action: 'Clear the bed · next: #0001 #2'
    })
  })

  it('asks for slicing first when the next unit needs it', () => {
    expect(turnaroundPriority('idle', true, next(true), 4)).toEqual({ tone: 'amber', action: 'Slice and send #0001 #2' })
  })

  it('asks to start the next unit when it is ready', () => {
    expect(turnaroundPriority('idle', true, next(false), 4)).toEqual({ tone: 'amber', action: 'Start #0001 #2' })
  })

  it('has the bed cleared after a cancelled print too', () => {
    expect(turnaroundPriority('cancelled', true, next(false), 4)?.action).toBe('Clear the bed · next: #0001 #2')
  })

  it('counts the units waiting when the printer has no next unit', () => {
    expect(turnaroundPriority('idle', true, null, 4)?.action).toBe('Start the next job · 4 waiting at Ready to Print')
    expect(turnaroundPriority('complete', true, null, 0)?.action).toBe('Clear the bed · work is waiting')
  })

  it('never says "queued", which reads as the farm queue', () => {
    for (const s of ['complete', 'idle'] as const) {
      for (const n of [null, next(true), next(false)]) {
        expect(turnaroundPriority(s, true, n, 2)?.action).not.toMatch(/queued/)
      }
    }
  })
})

describe('displayStatus', () => {
  const at = (state: LivePrinter['state'], bedClear: boolean) =>
    displayStatus({ enabled: true, online: true, state, bedClear, temperatures: [] } as unknown as LivePrinter)

  it.each(['complete', 'cancelled'] as const)('is idle once the bed of a %s print is cleared', (state) => {
    expect(at(state, false)).toBe(state)
    expect(at(state, true)).toBe('idle')
  })
})

describe('duration', () => {
  it('never says zero minutes', () => {
    expect([20, 60, 3700, 90_000].map(duration)).toEqual(['<1m', '1m', '1h 1m', '1d 1h'])
  })
})

describe('heldAlerts', () => {
  it('remembers only the alerts of printers that are away', () => {
    const held = heldAlerts(['1:offline', '2:paused', '3:unknown'])
    expect(['1:complete:a', '2:complete:a', '3:paused', '11:paused'].map(held)).toEqual([true, false, true, false])
  })
})

describe('shipByText', () => {
  // 13 Dec 2026, mid-morning local time
  const now = new Date(2026, 11, 13, 10, 30).getTime()

  it('shows the day and month this year, with no tone when there is time', () => {
    expect(shipByText('2026-12-20', now)).toMatchObject({ text: '20 Dec', tone: null })
  })

  it('adds the year for another year', () => {
    expect(shipByText('2027-01-02', now)?.text).toBe('2 Jan 2027')
  })

  it('is amber within two days', () => {
    expect(shipByText('2026-12-13', now)).toMatchObject({ tone: 'amber', title: 'Ship by 2026-12-13 (today)' })
    expect(shipByText('2026-12-15', now)?.tone).toBe('amber')
    expect(shipByText('2026-12-16', now)?.tone).toBeNull()
  })

  it('is red when overdue', () => {
    expect(shipByText('2026-12-11', now)).toMatchObject({ tone: 'red', title: 'Ship by 2026-12-11 (2 days overdue)' })
  })

  it('passes through a value it cannot read, and nothing for no date', () => {
    expect(shipByText('soon', now)).toMatchObject({ text: 'soon', tone: null })
    expect(shipByText(null, now)).toBeNull()
  })
})

function slot(label: string, over: Partial<LiveFilamentSlot> = {}): LiveFilamentSlot {
  return {
    label,
    color: '#ff0000',
    type: 'PLA',
    name: null,
    loaded: true,
    active: false,
    inNozzle: false,
    remainingPercent: null,
    ...over
  }
}

function printer(singleColour: boolean, filaments: LiveFilamentSlot[]) {
  return { singleColour, filaments } as LivePrinter
}

describe('shownSlots', () => {
  const trays = [slot('AMS 1·1'), slot('AMS 1·2', { loaded: false, color: null }), slot('AMS 1·3')]

  it('shows every slot on a multi-colour printer', () => {
    expect(shownSlots(printer(false, trays))).toHaveLength(3)
  })

  it('shows only the spool in the nozzle on a single-colour printer', () => {
    const p = printer(true, [slot('AMS 1·1'), slot('AMS 1·3', { inNozzle: true })])
    expect(shownSlots(p).map((s) => s.label)).toEqual(['AMS 1·3'])
    expect(noSpoolInNozzle(p)).toBe(false)
  })

  it('falls back to the loaded AMS trays when nothing is in the nozzle', () => {
    const p = printer(true, trays)
    expect(shownSlots(p).map((s) => s.label)).toEqual(['AMS 1·1', 'AMS 1·3'])
    expect(noSpoolInNozzle(p)).toBe(true)
  })
})

describe('swapExtruders', () => {
  it('takes the toolhead index from T0-style slot names only', async () => {
    const { swapExtruders } = await import('@/components/Farm/live/live-model')
    expect(swapExtruders([{ label: 'T1' }, { label: 'AMS 1·2' }, { label: 'T3' }])).toEqual([1, 3])
  })
})

describe('basicColourName', () => {
  it('names plain spool colours', async () => {
    const { basicColourName } = await import('@/components/Farm/live/live-model')
    expect(basicColourName('#000000')).toBe('Black')
    expect(basicColourName('#FFFFFF')).toBe('White')
    expect(basicColourName('#43AB4A')).toBe('Green')
    expect(basicColourName('#DF2835')).toBe('Red')
    expect(basicColourName('#446385')).toBe('Blue')
    expect(basicColourName('#7A5342')).toBe('Brown')
    expect(basicColourName('not a colour')).toBeNull()
  })
})

describe('printingName', () => {
  const order = (...units: object[]) => ({ units }) as unknown as FileOrderMatch

  it('names a print after its base engravings, else the product', () => {
    expect(printingName(order({ engraving: 'Coach Sam', shortName: 'Bobblehead' }))).toBe('Coach Sam')
    expect(printingName(order({ engraving: null, shortName: null, itemName: 'My Bestie' }))).toBe('My Bestie')
    expect(printingName(order({ engraving: 'Sam' }, { engraving: 'Alex' }, { engraving: 'Sam' }))).toBe('Sam · Alex')
  })

  it('leaves the file name to do when no unit matched', () => {
    expect(printingName(null)).toBeNull()
    expect(printingName(order())).toBeNull()
  })
})

describe('readinessOf', () => {
  const red = { color: '#E53935', type: 'PLA', paletteName: 'Red' }
  const unit = {
    colours: 2,
    neededColours: 2,
    needsSlicing: false,
    missing: [red],
    slots: [{ label: 'T0', color: '#2D9E59', type: 'PLA', loaded: true, action: 'swap', want: red }]
  } as NextPrintSuggestion

  it('counts the filament changes', () => {
    expect(readinessOf(unit).map((b) => b.label)).toEqual(['1 filament change'])
  })

  it('says first that the order is express or late', () => {
    expect(readinessOf({ ...unit, express: true, lateToStart: true }).map((b) => b.key)).toEqual(['express', 'late', 'filament_changes'])
    expect(readinessOf({ ...unit, express: true }).map((b) => b.key)).toEqual(['express', 'filament_changes'])
    expect(readinessOf({ ...unit, missing: [], express: true }).map((b) => b.key)).toEqual(['express', 'ready'])
  })

  it('leaves them to the swap plan when it shows', () => {
    expect(readinessOf(unit, true)).toEqual([])
    // No plan worked out: the badge is all there is
    expect(readinessOf({ ...unit, slots: [] }, true).map((b) => b.key)).toEqual(['filament_changes'])
  })
})

describe('nightText', () => {
  const at = (h: number, m = 0, day = 5) => new Date(2026, 0, day, h, m)
  const text = (over: Partial<NextPrintSuggestion>, now = at(20)) =>
    nightText({ standsStillSeconds: 0, runsThroughNight: false, ...over } as NextPrintSuggestion, now.getTime())?.text
  const through = { expectedEnd: at(8, 10, 6).toISOString(), runsThroughNight: true }
  const stops = { expectedEnd: at(22, 40).toISOString(), standsStillSeconds: 8 * 3600 + 1200 }

  it('says that a print runs through the night, or when the printer would stand still', () => {
    expect(text(through)).toMatch(/^Runs through the night, done ~0?8:10/)
    expect(text(stops)).toMatch(/^Would end ~(22|10):40.*, then idle until 0?7:00/)
  })

  it('is less sure when the print time is an average', () => {
    expect(text({ ...through, endEstimated: true })).toMatch(/^May run through the night/)
    expect(text({ ...stops, endEstimated: true })).toMatch(/^May end ~/)
  })

  it('names the day when the end is more than a day away', () => {
    expect(text({ ...through, expectedEnd: at(9, 0, 7).toISOString() })).toMatch(/done ~\S*Wed/)
  })

  it('says nothing about a print that ends in the day, or whose end is not known', () => {
    expect(text({ expectedEnd: at(16).toISOString() }, at(10))).toBeUndefined()
    expect(text({ expectedEnd: null, standsStillSeconds: null })).toBeUndefined()
    // An older server sends none of it
    expect(nightText({ ref: 'ORD-0001-1' } as NextPrintSuggestion, 0)).toBeNull()
    expect(nightText(null, 0)).toBeNull()
  })
})

it('says which spool may run out', () => {
  const short = { label: 'AMS 1·1', color: '#000000', paletteName: 'Black', neededGrams: 120, leftGrams: 80 }
  const texts = (shortages?: object[]) => shortageTexts({ shortages } as NextPrintSuggestion)
  expect(texts([short])).toEqual(['Black spool may run out: needs 120 g, about 80 g left'])
  expect(texts([{ ...short, paletteName: null }])[0]).toMatch(/^AMS 1·1 spool/)
  // An older server sends none
  expect(texts()).toEqual([])
  expect(shortageTexts(null)).toEqual([])
})

describe('lastPrintText', () => {
  const seenAt = new Date(2026, 0, 5, 10, 0).toISOString()
  const at = (h: number) => new Date(2026, 0, 5, h, 0).getTime()
  const lost = (over = {}, online = false) =>
    ({
      printerId: 1, name: 'Printer 1', enabled: true, online, state: online ? 'idle' : 'offline', error: 'timed out',
      lastPrint: { fileName: 'dir/a.gcode', progress: 42.7, remainingSeconds: 7200, order: null, seenAt, ...over }
    }) as unknown as LivePrinter

  it('says what was printing and when it is due', () => {
    expect(lastPrintText(lost(), at(11))).toMatch(/^Was printing a at 42%, last seen 10:00.*\. Due ~12:00.* if it kept going$/)
    expect(lastPrintText(lost(), at(13))).toMatch(/Should be done by now if it kept going$/)
    expect(lastPrintText(lost({ progress: null, remainingSeconds: null }), at(11))).toMatch(/^Was printing a, last seen 10:00/)
  })

  it('says nothing for a printer that is back or was not printing', () => {
    expect(lastPrintText(lost({}, true), at(11))).toBeNull()
    expect(lastPrintText({ ...lost(), lastPrint: null }, at(11))).toBeNull()
  })
})

describe('alertsOf', () => {
  it('stops asking for the bed as soon as it is marked clear, and keeps the rest', () => {
    const alerts = [{ id: '1:complete:a.gcode' }, { id: '1:ORD-0001-1:old_file_version' }]
    const at = (bedClear: boolean) => alertsOf({ bedClear, alerts } as unknown as LivePrinter).map((a) => a.id)
    expect(at(false)).toHaveLength(2)
    expect(at(true)).toEqual(['1:ORD-0001-1:old_file_version'])
    expect(alertsOf({} as LivePrinter)).toEqual([])
  })
})

describe('orders at risk', () => {
  const now = new Date(2026, 0, 5, 8).getTime()
  const risk = (orderNumber: string, over: Partial<OrderRisk> = {}): OrderRisk => ({
    orderId: `hc_${orderNumber}`,
    orderNumber,
    express: false,
    shipBy: '2026-01-06',
    expectedAt: new Date(2026, 0, 7, 14, 30).toISOString(),
    cause: 'queue',
    reason: 'waiting behind other prints',
    unitRef: `ORD-${orderNumber}-1`,
    unitsLeft: 1,
    ...over
  })

  it('is one alert that always shows, naming the first orders and counting the rest', () => {
    expect(atRiskAlert([], now)).toBeNull()
    const one = atRiskAlert([risk('0001', { expectedAt: null, reason: 'no working printer can take it' })], now)!
    expect(one.title).toBe('1 order will miss its ship-by date')
    expect(one.detail).toBe('#0001 ship by 6 Jan (no working printer can take it)')
    expect(needsSomeoneNow(one)).toBe(true)
    const ten = atRiskAlert(['0001', '0002', '0003', '0004', '0005', '0006', '0007', '0008', '0009', '0010'].map((n) => risk(n)), now)!
    expect(ten.title).toBe('10 orders will miss their ship-by date')
    expect(ten.detail).toMatch(/#0001 ship by 6 Jan, printed ~Wed,? 7 Jan .*#0008.* and 2 more$/)
  })

  it('keeps its id when an order leaves, and gets a new one when an order joins', () => {
    const id = atRiskId([risk('0002'), risk('0001')], [])
    expect(atRiskId([risk('0001')], ['', '3:paused', id])).toBe(id)
    expect(atRiskId([risk('0001'), risk('0003')], [id])).not.toBe(id)
  })
})

it('asks for someone now for a stalled print and a website link that stopped, not for every warning', () => {
  const needed = (id: string) => needsSomeoneNow({ id, severity: 'warning' } as Parameters<typeof needsSomeoneNow>[0])
  expect(['1:stalled', 'farm:orders-stale', 'farm:status-stuck', 'farm:files-failed'].every(needed)).toBe(true)
  expect(needed('order:hc_0001:file-due:2026-01-07')).toBe(true)
  expect(needed('order:hc_0001:reprint:ORD-0001-1')).toBe(true)
  expect(needed('1:spool:ORD-0001-1')).toBe(false)
  expect(needed('farm:low-utilisation')).toBe(false)
})
