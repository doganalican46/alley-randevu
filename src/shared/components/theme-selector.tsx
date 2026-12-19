import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getThemePreference, setThemePreference } from '@/core/platform/system-theme'

export function ThemeSelector() {
  const { t } = useTranslation()
  const [value, setValue] = useState(getThemePreference)

  return (
    <select
      aria-label={t('theme.label')}
      className="min-h-10 rounded-xl border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-800 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      value={value}
      onChange={(event) => {
        const next = event.currentTarget.value
        if (next === 'system' || next === 'light' || next === 'dark') {
          setThemePreference(next)
          setValue(next)
        }
      }}
    >
      <option value="system">{t('theme.system')}</option>
      <option value="light">{t('theme.light')}</option>
      <option value="dark">{t('theme.dark')}</option>
    </select>
  )
}
