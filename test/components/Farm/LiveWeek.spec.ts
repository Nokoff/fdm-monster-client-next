import { flushPromises, shallowMount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FarmService, type WeekFigures } from '@/backend/farm.service'
import LiveRound from '@/components/Farm/live/LiveRound.vue'
import { countedSince, weekRows } from '@/components/Farm/live/live-week'

// Made-up printers and orders only
const lost = (cause: string, label: string, hours: number) => ({
  cause,
  label,
  seconds: hours * 3600,
  printers: [{ name: 'P2', seconds: hours * 3600 }]
})
const week = (over: Partial<WeekFigures> = {}): WeekFigures => ({
  from: '',
  to: '',
  prints: { finished: 12, failed: 1, cancelled: 0 },
  orders: { due: 5, inTime: 4, late: ['0003'] },
  time: {
    since: null,
    printingSeconds: 90 * 3600,
    printingPercent: 60,
    nightSeconds: 0,
    lost: [lost('bed', 'Bed not cleared', 8), lost('fault', 'Printer fault', 0.2)]
  },
  ...over
})

it('puts this week next to last week, the worst loss first', () => {
  const last = week()
  last.time!.lost = [lost('offline', 'Offline', 3), lost('bed', 'Bed not cleared', 2)]
  expect(weekRows(week(), last).map((r) => [r.label, r.current, r.last])).toEqual([
    ['Orders printed before their ship-by day', '4 of 5', '4 of 5'],
    ['Prints finished', '12', '12'],
    ['Prints failed', '1', '1'],
    ['Hours printed', '90 h (60%)', '90 h (60%)'],
    ['Lost: bed not cleared', '8 h', '2 h'],
    ['Lost: printer fault', '< 1 h', '0 h'],
    ['Lost: offline', '0 h', '3 h']
  ])
  expect(weekRows(week(), last)[0].detail).toBe('Not in time this week: #0003')
  expect(weekRows(week(), last).filter((r) => r.firstLost)).toHaveLength(1)
})

it('does not show hours that were not counted as none', () => {
  const rows = weekRows(week(), week({ time: null, orders: { due: 0, inTime: 0, late: [] } }))
  expect(rows.filter((r) => r.last === '–')).toHaveLength(4)
  const since = { ...week().time!, since: '2026-01-07' }
  expect(countedSince(week({ time: since }), week({ time: null }))).toMatch(/7/)
  expect(countedSince(week({ time: since }), week())).toBeNull()
})

beforeEach(() => void vi.useFakeTimers({ now: new Date(2026, 0, 5, 9) }))
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('shows the best time for a round, and nothing when there is none', async () => {
  const at = (h: number, m = 0) => new Date(2026, 0, 5, h, m).toISOString()
  const printer = (n: number) => ({ printerId: n, name: `P${n}`, freeAt: at(9) })
  const get = vi.spyOn(FarmService, 'getLiveRound')
  get.mockResolvedValue({ round: { at: at(11, 20), printers: [printer(1), printer(2)], later: [printer(3)] } })
  const wrapper = shallowMount(LiveRound)
  await flushPromises()
  expect(wrapper.text()).toMatch(/Best round: 11:20.* · 2 printers/)
  expect(wrapper.attributes('title')).toMatch(/P1 .*P2 .*Free later: P3/)

  get.mockResolvedValue({ round: { at: at(9), printers: [printer(1), printer(2)], later: [] } })
  await vi.advanceTimersByTimeAsync(60_000)
  expect(wrapper.text()).toContain('Best round: now')

  get.mockRejectedValue(new Error())
  await vi.advanceTimersByTimeAsync(60_000)
  expect(wrapper.find('.lr-chip').exists()).toBe(false)
  wrapper.unmount()
})
