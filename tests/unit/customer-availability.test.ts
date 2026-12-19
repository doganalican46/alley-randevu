import { describe, expect, it } from 'vitest'
import { excludeCustomerConflicts } from '@/features/booking/model/customer-availability'

const booked = {
  startsAt: '2027-01-04T10:00:00+03:00',
  endsAt: '2027-01-04T10:30:00+03:00'
}
const sameTime = {
  staffId: 'other-staff',
  staffName: 'Other staff',
  startsAt: '2027-01-04T07:00:00Z',
  endsAt: '2027-01-04T07:30:00Z'
}

describe('customer booking availability', () => {
  it.each(['PENDING', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'] as const)(
    'filters simultaneous and overlapping slots across staff while %s',
    (status) => {
      const overlap = {
        ...sameTime,
        startsAt: '2027-01-04T07:15:00Z',
        endsAt: '2027-01-04T07:45:00Z'
      }
      const adjacent = {
        ...sameTime,
        startsAt: '2027-01-04T07:30:00Z',
        endsAt: '2027-01-04T08:00:00Z'
      }
      expect(
        excludeCustomerConflicts([sameTime, overlap, adjacent], [{ ...booked, status }])
      ).toEqual([adjacent])
    }
  )

  it.each(['CANCELLED', 'REJECTED', 'EXPIRED', 'COMPLETED', 'NO_SHOW'] as const)(
    'does not hide an otherwise available slot after %s',
    (status) => {
      expect(excludeCustomerConflicts([sameTime], [{ ...booked, status }])).toEqual([sameTime])
    }
  )
})
