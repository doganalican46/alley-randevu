import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/features/auth/auth-context'
import { readCustomerReturn, rememberCustomerReturn } from '@/features/auth/data/booking-return'
import { PageLoader } from '@/shared/components/page-loader'

export default function AuthCallbackPage() {
  const { user, isLoading } = useAuth()
  const navigate = useNavigate()
  const [customerReturn] = useState(readCustomerReturn)

  useEffect(() => {
    if (isLoading) return
    if (user && customerReturn) {
      rememberCustomerReturn('/onboarding')
      navigate(customerReturn, { replace: true })
      return
    }
    navigate(user ? '/onboarding' : '/login', {
      replace: true,
      state: customerReturn ? { from: customerReturn } : undefined
    })
  }, [customerReturn, isLoading, navigate, user])

  return <PageLoader />
}
