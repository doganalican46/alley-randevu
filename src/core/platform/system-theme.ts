export type ThemePreference = 'system' | 'light' | 'dark'

const themeKey = 'alley-theme'
const themeChange = 'alley-theme-change'
let preference: ThemePreference = 'system'

export function getThemePreference(): ThemePreference {
  return preference
}

export function setThemePreference(value: ThemePreference): void {
  preference = value
  try {
    window.localStorage.setItem(themeKey, value)
  } catch {
    // The current tab still supports switching themes without storage.
  }
  window.dispatchEvent(new Event(themeChange))
}

export function initializeSystemTheme(): () => void {
  const colorScheme = window.matchMedia('(prefers-color-scheme: dark)')
  try {
    const stored = window.localStorage.getItem(themeKey)
    preference = stored === 'light' || stored === 'dark' ? stored : 'system'
  } catch {
    preference = 'system'
  }
  const syncTheme = () => {
    const dark = preference === 'dark' || (preference === 'system' && colorScheme.matches)
    document.documentElement.classList.toggle('dark', dark)
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  }

  syncTheme()
  colorScheme.addEventListener('change', syncTheme)

  window.addEventListener(themeChange, syncTheme)

  return () => {
    colorScheme.removeEventListener('change', syncTheme)
    window.removeEventListener(themeChange, syncTheme)
  }
}
