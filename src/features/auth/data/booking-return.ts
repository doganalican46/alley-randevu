const storageKey = 'alley-auth-customer-return'
const maxAge = 60 * 60 * 1000

export function isCustomerReturnPath(path: string): boolean {
  return (
    /^\/(?:b\/[a-z0-9-]+\/book|app\/appointments)(?:\?[^#]*)?$/.test(path) ||
    /^\/staff-invite\/[a-f0-9-]{36}$/i.test(path)
  )
}

export function rememberCustomerReturn(path: string): void {
  try {
    if (isCustomerReturnPath(path)) {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({ path, expires: Date.now() + maxAge })
      )
    } else {
      window.localStorage.removeItem(storageKey)
    }
  } catch {
    // A blocked browser store falls back to the normal sign-in destination.
  }
}

export function readCustomerReturn(): string | undefined {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return
    const data: unknown = JSON.parse(raw)
    if (
      typeof data === 'object' &&
      data !== null &&
      'path' in data &&
      typeof data.path === 'string' &&
      'expires' in data &&
      typeof data.expires === 'number' &&
      data.expires > Date.now() &&
      isCustomerReturnPath(data.path)
    )
      return data.path
  } catch {
    // Treat unavailable or malformed storage as an absent preference.
  }
}
