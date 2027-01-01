import { describe, expect, it } from 'vitest'
import {
  alertSpeech,
  announcements,
  autoResumeHoldMs,
  createAlertWatcher,
  LOW_USE_ID,
  soundCategory
} from '@/components/Farm/live/alert-sounds'
import type { LiveAlert } from '@/components/Farm/live/live-model'

// Made-up alerts, with the ids the server gives them
const alert = (id: string, over: Partial<LiveAlert> = {}): LiveAlert => ({
  id, severity: 'warning', kind: 'operational', printerId: Number(id.split(':')[0]) || null, printerName: 'Printer 1',
  orderNumber: null, unit: null, title: 'Paused', detail: null, action: '', url: null, ...over
})

const paused = [alert('1:paused')]
const pausedItself = alert('1:pause-printer:Load filament', { title: 'Paused by the printer', detail: 'Load filament' })
const failed = [alert('2:error:', { severity: 'critical', kind: 'hardware', title: 'Printer error' })]
const offline = [alert('1:offline', { title: 'Offline' })]
const finished = [alert('1:complete:a.gcode', { severity: 'info', kind: 'info', title: 'Finished' })]
const lowUse = alert(LOW_USE_ID, { printerName: 'Farm', title: 'Low utilisation', detail: '20% printing, below 50%, with work waiting' })

describe('soundCategory', () => {
  it('sorts each kind of alert into its sound', () => {
    const pauseError = alert('1:pause-error:Jam', { severity: 'critical', kind: 'hardware' })
    expect([...failed, pauseError, pausedItself, ...paused, ...offline, ...finished, lowUse].map(soundCategory)).toEqual([
      'failed', 'failed', 'paused', 'paused', 'offline', 'finished', 'lowUse'
    ])
    expect(soundCategory({ id: 'server', kind: 'hardware' } as LiveAlert)).toBe('offline')
  })
})

it('sounds a stalled print as a pause and a stopped website link as an order warning', () => {
  const stalled = alert('1:stalled', { title: 'Print not moving', detail: 'No progress since 10:05, at 42%' })
  const link = alert('farm:orders-stale', { kind: 'workflow', printerName: 'Farm', title: 'Website orders not arriving', detail: 'None since 10:00' })
  expect([stalled, link].map(soundCategory)).toEqual(['paused', 'warning'])
  expect(link.printerId).toBeNull()
  expect([stalled, link].map(alertSpeech)).toEqual([
    'Printer 1: Print not moving. No progress since 10:05, at 42%',
    'Farm: Website orders not arriving'
  ])
  // Auto-resume only clears pauses, so this one does not wait for it
  const update = createAlertWatcher()
  update([], {}, 0)
  expect(update([stalled, link], {}, 5000, () => 15)).toEqual([stalled, link])
})

describe('createAlertWatcher', () => {
  it('stays quiet about what is there on opening, then sounds each new alert once, most urgent first', () => {
    const update = createAlertWatcher()
    expect(update(paused, {}, 0)).toEqual([])
    const all = [...paused, ...failed, lowUse]
    expect(update(all, {}, 5000).map(soundCategory)).toEqual(['failed', 'lowUse'])
    expect(update(all, {}, 10_000)).toEqual([])
  })

  it('does not repeat itself about a printer that was away for a while', () => {
    const update = createAlertWatcher()
    const done = finished
    const away = offline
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
  it('names the printer and what happened', () => {
    expect(alertSpeech(pausedItself)).toBe('Printer 1: Paused by the printer. Load filament')
    expect(alertSpeech(offline[0])).toBe('Printer 1 is offline')
    expect(alertSpeech({ ...offline[0], severity: 'critical' })).toBe('Printer 1 went offline during a print')
    expect(alertSpeech(finished[0])).toBe('Printer 1 has finished printing')
    expect(alertSpeech(lowUse)).toBe('Low utilisation. 20% printing, below 50%, with work waiting')
  })

  it('leaves a long reason on screen', () => {
    expect(alertSpeech({ ...pausedItself, detail: 'x'.repeat(81) })).toBe('Printer 1: Paused by the printer')
  })

  it('sums up a crowd of alerts', () => {
    const many = Array.from({ length: 8 }, () => failed[0])
    expect(announcements(many)).toHaveLength(5)
    expect(announcements(many)[4]).toBe('And 4 more alerts')
  })
})
