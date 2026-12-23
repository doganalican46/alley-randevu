import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import '@/locales/i18n'
import BookingPage from '@/features/booking/pages/booking-page'

const { sendBookingLink, createCustomerAppointment } = vi.hoisted(() => ({
  sendBookingLink: vi.fn(),
  createCustomerAppointment: vi.fn()
}))

vi.mock('@/core/config/env', () => ({ env: { isSupabaseConfigured: true } }))
vi.mock('@/features/auth/auth-context', () => ({
  useAuth: () => ({ user: null, isLoading: false })
}))
vi.mock('@/features/auth/data/auth.repository', () => ({ authRepository: { sendBookingLink } }))
vi.mock('@/features/booking/data/public-business.repository', async () => {
  const { demoPublicBusiness } = await import('@/features/booking/model/public-business')
  return {
    getPublicBusiness: async () => ({ ...demoPublicBusiness, slug: 'test-business', isDemo: false })
  }
})
vi.mock('@/features/booking/data/booking.repository', () => ({
  createCustomerAppointment,
  getCustomerAppointments: vi.fn(),
  getAvailability: async () => [
    {
      staffId: 'staff-test',
      staffName: 'Test Staff',
      startsAt: '2027-01-01T07:00:00Z',
      endsAt: '2027-01-01T07:30:00Z'
    }
  ]
}))

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

it('requests a booking email from the selected slot without navigating to password login', async () => {
  sendBookingLink.mockResolvedValue(undefined)
  const queryClient = new QueryClient()
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/b/test-business/book']}>
        <Routes>
          <Route path="/b/:slug/book" element={<BookingPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )

  fireEvent.click(await screen.findByRole('button', { name: '10:00' }))
  const send = screen.getByRole('button', { name: 'Doğrulama bağlantısı gönder' })
  fireEvent.click(send)
  expect(sendBookingLink).not.toHaveBeenCalled()
  fireEvent.change(screen.getByRole('textbox', { name: /ad soyad/i }), {
    target: { value: 'Test Customer' }
  })
  fireEvent.change(screen.getByRole('textbox', { name: /e-posta/i }), {
    target: { value: 'customer@example.test' }
  })
  fireEvent.click(send)

  expect(await screen.findByRole('status')).toHaveTextContent('E-postanızı kontrol edin')
  expect(sendBookingLink).toHaveBeenCalledExactlyOnceWith('customer@example.test', 'Test Customer')
  expect(createCustomerAppointment).not.toHaveBeenCalled()
  expect(window.localStorage.getItem('alley-auth-customer-return')).toContain('staff=staff-test')
})
