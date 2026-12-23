import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/features/auth/auth-context'

export function AccountIdentity() {
  const { user, signOut } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  if (!user) return null
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
      <p className="min-w-0 break-all text-slate-600 dark:text-slate-300">
        {t('workspace.signedInAs')}{' '}
        <strong>{user.email ?? user.phone ?? t('workspace.sessionAccount')}</strong>
      </p>
      <button
        type="button"
        disabled={pending}
        className="button button-ghost"
        onClick={async () => {
          setPending(true)
          setFailed(false)
          try {
            await signOut()
            navigate('/login', { replace: true, state: { from: location.pathname } })
          } catch {
            setFailed(true)
            setPending(false)
          }
        }}
      >
        {t('workspace.signOut')}
      </button>
      {failed && <p role="alert">{t('workspace.signOutError')}</p>}
    </div>
  )
}
