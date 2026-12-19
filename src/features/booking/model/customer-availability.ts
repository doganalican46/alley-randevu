import type {
  AppointmentRecord,
  AvailabilitySlot
} from '@/features/booking/data/booking.repository'

const activeStatuses = new Set<AppointmentRecord['status']>([
  'PENDING',
  'CONFIRMED',
  'CHECKED_IN',
  'IN_PROGRESS'
])

export function excludeCustomerConflicts(
  slots: readonly AvailabilitySlot[],
  appointments: readonly Pick<AppointmentRecord, 'status' | 'startsAt' | 'endsAt'>[]
): AvailabilitySlot[] {
  const occupied = appointments
    .filter(({ status }) => activeStatuses.has(status))
    .map(({ startsAt, endsAt }) => [Date.parse(startsAt), Date.parse(endsAt)] as const)

  return slots.filter(({ startsAt, endsAt }) => {
    const start = Date.parse(startsAt)
    const end = Date.parse(endsAt)
    return !occupied.some(([busyStart, busyEnd]) => start < busyEnd && busyStart < end)
  })
}
