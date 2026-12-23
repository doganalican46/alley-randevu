import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '@/features/auth/auth-context'
import { listBusinessWorkspaces } from '@/features/businesses/data/business-membership.repository'
import { AccountIdentity } from '@/shared/components/account-identity'
import { PageLoader } from '@/shared/components/page-loader'

export default function BusinessWorkspacesPage() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const workspaces = useQuery({
    queryKey: ['business-workspaces', user?.id],
    queryFn: () => listBusinessWorkspaces(user?.id ?? ''),
    enabled: Boolean(user?.id),
    retry: false
  })

  if (workspaces.isLoading) return <PageLoader />
  const onlyWorkspace = workspaces.data?.length === 1 ? workspaces.data[0] : undefined
  if (onlyWorkspace) {
    return <Navigate to={workspacePath(onlyWorkspace)} replace />
  }
  return (
    <section className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="text-3xl font-black">{t('workspace.title')}</h1>
      <AccountIdentity />
      {workspaces.isError ? (
        <div role="alert" className="panel mt-6">
          <p>{t('dashboard.loadError')}</p>
          <button
            type="button"
            className="button button-ghost mt-2"
            onClick={() => void workspaces.refetch()}
          >
            {t('dashboard.retry')}
          </button>
        </div>
      ) : workspaces.data?.length ? (
        <ul className="panel mt-6 space-y-2">
          {workspaces.data.map((workspace) => (
            <li key={workspace.id}>
              <Link className="button button-ghost" to={workspacePath(workspace)}>
                {workspace.name}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="panel mt-6">
          <p>{t('workspace.empty')}</p>
          <Link className="button button-primary mt-4" to="/onboarding">
            {t('workspace.create')}
          </Link>
        </div>
      )}
    </section>
  )
}

function workspacePath({ id, role }: { id: string; role: string }) {
  return `/business/${id}${role === 'staff' ? '/team' : ''}`
}
