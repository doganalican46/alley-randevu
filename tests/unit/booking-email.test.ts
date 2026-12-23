import { beforeEach, describe, expect, it, vi } from 'vitest'
import { authRepository } from '@/features/auth/data/auth.repository'

const { signInWithOtp } = vi.hoisted(() => ({ signInWithOtp: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  getSupabaseClient: () => ({ auth: { signInWithOtp } })
}))

vi.mock('@/core/config/env', () => ({ env: { appUrl: 'https://booking.example.test' } }))

describe('passwordless booking verification', () => {
  beforeEach(() => signInWithOtp.mockReset())

  it('requests an email link without requiring a password for a new customer', async () => {
    signInWithOtp.mockResolvedValue({ error: null })
    await authRepository.sendBookingLink('customer@example.test', 'Test Customer')
    expect(signInWithOtp).toHaveBeenCalledExactlyOnceWith({
      email: 'customer@example.test',
      options: {
        shouldCreateUser: true,
        data: { full_name: 'Test Customer' },
        emailRedirectTo: 'https://booking.example.test/auth/callback'
      }
    })
  })

  it('propagates email errors so the booking screen can report a failure', async () => {
    signInWithOtp.mockResolvedValue({ error: { message: 'Too many requests' } })
    await expect(
      authRepository.sendBookingLink('customer@example.test', 'Test Customer')
    ).rejects.toMatchObject({
      code: 'AUTHENTICATION_ERROR'
    })
  })

  it('does not create a new identity when a customer returns to view appointments', async () => {
    signInWithOtp.mockResolvedValue({ error: null })
    await authRepository.sendBookingLink('customer@example.test')
    expect(signInWithOtp).toHaveBeenCalledExactlyOnceWith({
      email: 'customer@example.test',
      options: {
        shouldCreateUser: false,
        emailRedirectTo: 'https://booking.example.test/auth/callback'
      }
    })
  })
})
