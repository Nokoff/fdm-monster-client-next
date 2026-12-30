import { describe, expect, it } from 'vitest'
import { greeting } from '@/shared/branding.constants'

describe('greeting', () => {
  it.each([
    [4, 'Good evening'],
    [5, 'Good morning'],
    [11, 'Good morning'],
    [12, 'Good afternoon'],
    [17, 'Good afternoon'],
    [18, 'Good evening']
  ])('at %i:00 says %s', (hour, text) => {
    expect(greeting(new Date(2026, 0, 1, hour))).toBe(text)
  })
})
