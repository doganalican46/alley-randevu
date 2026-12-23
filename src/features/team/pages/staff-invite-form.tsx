import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createStaffInvitation } from '@/features/team/data/staff-invitations.repository'

export function StaffInviteForm({ businessId, staffId }: { businessId: string; staffId: string }) {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const invitation = useMutation({
    mutationFn: () => createStaffInvitation(businessId, staffId, email)
  })
  return (
    <form
      className="mt-5 space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800"
      onSubmit={(event) => {
        event.preventDefault()
        invitation.mutate()
      }}
    >
      <label className="block">
        {t('staffInvite.email')}
        <input
          className="form-input-wrap mt-1 block w-full"
          type="email"
          required
          maxLength={254}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
            invitation.reset()
          }}
        />
      </label>
      <button className="button button-ghost" type="submit" disabled={invitation.isPending}>
        {t('staffInvite.create')}
      </button>
      {invitation.data && (
        <label className="block">
          {t('staffInvite.link')}
          <input
            className="form-input-wrap mt-1 block w-full"
            readOnly
            value={new URL('/staff-invite/' + invitation.data, window.location.origin).href}
            onFocus={(event) => event.target.select()}
          />
          <small>{t('staffInvite.share')}</small>
        </label>
      )}
      {invitation.isError && <p role="alert">{t('staffInvite.createError')}</p>}
    </form>
  )
}
