import { describe, expect, it } from 'vitest'
import {
  alertSpeech,
  announcements,
  autoResumeHoldMs,
  createAlertWatcher,
  lowUseAlert,
  soundCategory
} from '@/components/Farm/live/alert-sounds'
import { alertsFor, type LiveAlert } from '@/components/Farm/live/live-model'
import type { LivePrinter } from '@/backend/farm.service'

const printer = (over: Partial<LivePrinter>) =>
  ({ printerId: 1, name: 'Printer 1', enabled: true, online: true, state: 'printing', ...over }) as LivePrinter

const categories = (over: Partial<LivePrinter>) => alertsFor(printer(over)).map(soundCategory)

const paused = alertsFor(printer({ state: 'paused' }))
const failed = alertsFor(printer({ printerId: 2, state: 'error' }))

describe('soundCategory', () => {
  it('sorts each kind of alert into its sound', () => {
    expect(categories({ state: 'error' })).toEqual(['failed'])
    expect(categories({ state: 'paused', stateMessage: 'Runout', printerState: 'error' })).toEqual(['failed'])
    expect(categories({ state: 'paused', stateMessage: 'Load filament' })).toEqual(['paused'])
    expect(categories({ state: 'paused' })).toEqual(['paused'])
    expect(categories({ online: false })).toEqual(['offline'])
    expect(categories({ state: 'complete', fileName: 'a.gcode' })).toEqual(['finished'])
    expect(soundCategory(lowUseAlert(20, 50))).toBe('lowUse')
    expect(soundCategory({ id: 'server', kind: 'hardware' } as LiveAlert)).toBe('offline')
  })
})

describe('createAlertWatcher', () => {
  it('stays quiet about what is there on opening, then sounds each new alert once, most urgent first', () => {
    const update = createAlertWatcher()
    expect(update(paused, {}, 0)).toEqual([])
    const all = [...paused, ...failed, lowUseAlert(20, 50)]
    expect(update(all, {}, 5000).map(soundCategory)).toEqual(['failed', 'lowUse'])
    expect(update(all, {}, 10_000)).toEqual([])
  })

  it('does not repeat itself about a printer that was away for a while', () => {
    const update = createAlertWatcher()
    const done = alertsFor(printer({ state: 'complete', fileName: 'a.gcode' }))
    const away = alertsFor(printer({ online: false }))
    update([], {}, 0)
    expect(update(done, {}, 5000)).toEqual(done)
    update(away, {}, 10_000)
    expect(update(away, {}, 200_000)).toEqual(away)
    expect(update(done, {}, 205_000)).toEqual([])
    // Finished again later: that is a new print
    update([], {}, 210_000)
    update([], {}, 280_000)
    expect(update(done, {}, 285_000)).toEqual(done)
  })

  it('does not sound an acknowledged alert', () => {
    const update = createAlertWatcher()
    update([], {}, 0)
    expect(update(paused, { [paused[0].id]: 1 }, 5000)).toEqual([])
  })

  it('holds a pause back where auto-resume may clear it', () => {
    const update = createAlertWatcher()
    update([], {}, 0)
    expect(update(paused, {}, 5000, () => 15)).toEqual([])
    // Resumed, then paused again later: the hold starts over
    expect(update([], {}, 20_000, () => 15)).toEqual([])
    expect(update(paused, {}, 25_000 + autoResumeHoldMs(15), () => 15)).toEqual([])
    expect(update(paused, {}, 25_000 + 2 * autoResumeHoldMs(15), () => 15)).toEqual(paused)
  })

  it('holds a pause back only as long as the auto-resume wait needs', () => {
    const update = createAlertWatcher()
    update([], {}, 0)
    expect(update(paused, {}, 5000, () => 2)).toEqual([])
    expect(update(paused, {}, 5000 + autoResumeHoldMs(2), () => 2)).toEqual(paused)
  })

  it('treats a brief flicker as the same alert', () => {
    const update = createAlertWatcher()
    update([], {}, 0)
    expect(update(failed, {}, 5000)).toEqual(failed)
    update([], {}, 10_000)
    expect(update(failed, {}, 15_000)).toEqual([])
    update([], {}, 100_000)
    expect(update(failed, {}, 105_000)).toEqual(failed)
  })
})

describe('alertSpeech', () => {
  const said = (over: Partial<LivePrinter>) => alertsFor(printer(over)).map(alertSpeech)

  it('names the printer and what happened', () => {
    expect(said({ state: 'error' })).toEqual(['Printer 1: Printer error'])
    expect(said({ state: 'paused', stateMessage: 'Load filament' })).toEqual([
      'Printer 1: Paused by the printer. Load filament'
    ])
    expect(said({ online: false })).toEqual(['Printer 1 is offline'])
    const lastPrint = { fileName: 'a.gcode', progress: 40, remainingSeconds: null, order: null, seenAt: '2026-01-05T10:00:00' }
    expect(said({ online: false, lastPrint })).toEqual(['Printer 1 went offline during a print'])
    expect(said({ state: 'complete', fileName: 'a.gcode' })).toEqual(['Printer 1 has finished printing'])
    expect(alertSpeech(lowUseAlert(20, 50))).toBe('Low utilisation. 20% printing, below 50%, with work waiting')
  })

  it('leaves a long reason on screen', () => {
    expect(said({ state: 'paused', stateMessage: 'x'.repeat(81) })).toEqual(['Printer 1: Paused by the printer'])
  })

  it('sums up a crowd of alerts', () => {
    const many = Array.from({ length: 8 }, () => failed[0])
    expect(announcements(many)).toHaveLength(5)
    expect(announcements(many)[4]).toBe('And 4 more alerts')
  })
})
