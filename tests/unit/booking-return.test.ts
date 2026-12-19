import { afterEach, describe, expect, it, vi } from 'vitest'
import { readCustomerReturn, rememberCustomerReturn } from '@/features/auth/data/booking-return'

describe('customer return after email verification', () => {
  afterEach(() => {
    rememberCustomerReturn('/onboarding')
    vi.useRealTimers()
  })

  it('keeps the service and time selection across tabs on the same origin', () => {
    const path = '/b/test-business/book?service=fixture&start=2027-01-01T10%3A00%3A00Z'
    rememberCustomerReturn(path)
    expect(readCustomerReturn()).toBe(path)
  })

  it('does not accept external or unrelated return destinations', () => {
    for (const path of ['//example.com', 'https://example.com', '/business/demo', '/onboarding']) {
      rememberCustomerReturn(path)
      expect(readCustomerReturn()).toBeUndefined()
    }
  })

  it('expires an abandoned reservation', () => {
    vi.useFakeTimers()
    rememberCustomerReturn('/app/appointments')
    vi.advanceTimersByTime(60 * 60 * 1000)
    expect(readCustomerReturn()).toBeUndefined()
  })
})
