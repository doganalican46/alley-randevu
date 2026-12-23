import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/auth-context'
import { acceptStaffInvitation } from '@/features/team/data/staff-invitations.repository'
import { AccountIdentity } from '@/shared/components/account-identity'
import { PageLoader } from '@/shared/components/page-loader'

export default function StaffInvitePage() {
  const { invitationId = '' } = useParams()
  const { user, isLoading } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const invitation = useMutation({
    mutationFn: () => acceptStaffInvitation(invitationId),
    onSuccess: (businessId) => navigate('/business/' + businessId + '/team', { replace: true })
  })
  if (isLoading) return <PageLoader />

  const from = '/staff-invite/' + invitationId
  return (
    <section className="panel mx-auto my-12 max-w-xl">
      <h1 className="text-2xl font-black">{t('staffInvite.title')}</h1>
      <p className="mt-3">{t('staffInvite.description')}</p>
      <AccountIdentity />
      <div className="mt-6 flex flex-wrap gap-3">
        {user ? (
          <button
            className="button button-primary"
            type="button"
            disabled={invitation.isPending}
            onClick={() => invitation.mutate()}
          >
            {t('staffInvite.accept')}
          </button>
        ) : (
          <>
            <Link className="button button-primary" to="/login" state={{ from }}>
              {t('nav.login')}
            </Link>
            <Link className="button button-ghost" to="/register" state={{ from }}>
              {t('staffInvite.register')}
            </Link>
          </>
        )}
      </div>
      {invitation.isError && (
        <p role="alert" className="mt-3">
          {t('staffInvite.acceptError')}
        </p>
      )}
    </section>
  )
}
