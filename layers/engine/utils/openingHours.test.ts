import { collapseHours, formatDayHours, formatHm, withExceptions } from './openingHours'
import { describe, expect, it } from 'vite-plus/test'

const day = { open: '11:30', close: '22:00' }
const everyDay = {
  monday: day,
  tuesday: day,
  wednesday: day,
  thursday: day,
  friday: day,
  saturday: day,
  sunday: day,
}
describe('collapseHours', () => {
  it('seven identical days are one line', () => {
    expect(collapseHours(everyDay)).toEqual([{ from: 'monday', to: 'sunday', hours: day }])
  })

  it('a closed day and a split day break the runs', () => {
    const split = { open: '11:30', close: '14:00', dinnerOpen: '18:00', dinnerClose: '22:00' }
    expect(
      collapseHours({ ...everyDay, tuesday: null, saturday: split, sunday: { ...split } }),
    ).toEqual([
      { from: 'monday', to: 'monday', hours: day },
      { from: 'tuesday', to: 'tuesday', hours: null },
      { from: 'wednesday', to: 'friday', hours: day },
      { from: 'saturday', to: 'sunday', hours: split },
    ])
    // A day left out is closed, like an explicit null.
    expect(collapseHours({ monday: day }).at(-1)).toEqual({
      from: 'tuesday',
      to: 'sunday',
      hours: null,
    })
  })
})

describe('formatting', () => {
  it('writes 11h30 in French and 11:30 elsewhere', () => {
    expect(formatHm('11:30', 'fr')).toBe('11h30')
    expect(formatHm('22:00', 'fr-BE')).toBe('22h00')
    expect(formatHm('11:30', 'en')).toBe('11:30')
  })

  it('writes one service, two services, or closed', () => {
    const split = { open: '12:00', close: '14:30', dinnerOpen: '18:00', dinnerClose: '22:30' }
    expect(formatDayHours(day, 'en', 'Closed')).toBe('11:30 - 22:00')
    expect(formatDayHours(split, 'fr', 'Fermé')).toBe('12h00 - 14h30, 18h00 - 22h30')
    expect(formatDayHours(null, 'fr', 'Fermé')).toBe('Fermé')
    // No break: the evening starts when lunch ends, or before.
    for (const dinnerOpen of ['15:00', '14:45'])
      expect(
        formatDayHours(
          { open: '11:00', close: '15:00', dinnerOpen, dinnerClose: '22:00' },
          'fr',
          'Fermé',
        ),
      ).toBe('11h00 - 22h00')
  })
})

describe('withExceptions', () => {
  // Wednesday 30 December 2026, 23:30 in Brussels (still the 30th there).
  const now = new Date('2026-12-30T22:30:00Z')

  it('replaces the day of an exception within the week, today included', () => {
    const late = { open: '18:00', close: '23:00' }
    const hours = withExceptions(
      everyDay,
      [
        { date: '2026-12-30', schedule: late },
        { date: '2027-01-01', schedule: null },
      ],
      now,
    )
    expect(hours).toEqual({ ...everyDay, wednesday: late, friday: null })
    expect(everyDay.friday).toBe(day)
  })

  it('leaves the same weekday alone when the exception is past or a week away', () => {
    const exceptions = ['2026-12-29', '2027-01-06', 'x'].map((date) => ({ date, schedule: null }))
    expect(withExceptions(everyDay, exceptions, now)).toEqual(everyDay)
  })
})
