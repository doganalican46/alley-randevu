import { expect, test } from '@playwright/test'

test('booking demo clearly reflects the selected time without creating a reservation', async ({
  page
}) => {
  await page.goto('/b/alley-barber/book')
  const time = page.getByRole('button', { name: '11:30', exact: true })
  await expect(time).toHaveAttribute('aria-pressed', 'false')
  await time.click()
  await expect(time).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('aside dd').filter({ hasText: '11:30' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Randevuyu onayla' })).toBeDisabled()
})

test('light theme survives reload and customer appointments lead to login', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  const theme = page.getByRole('combobox', { name: 'Görünüm' })
  const preview = page.getByTestId('hero-dashboard-preview')
  await expect(page.locator('html')).toHaveClass('dark')
  await expect(preview).toHaveCSS('background-color', 'rgba(15, 23, 42, 0.92)')
  await theme.selectOption('light')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await page.reload()
  await expect(theme).toHaveValue('light')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await expect(preview).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.92)')

  const appointments = page.getByRole('link', { name: 'Randevularım', exact: true })
  if (!(await appointments.isVisible())) {
    await page.getByRole('button', { name: 'Menüyü aç veya kapat' }).click()
  }
  await appointments.click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'Hesabına giriş yap' })).toBeVisible()
})

test('business login from the home page has its own sign-in screen', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const login = page.locator('header').getByRole('link', { name: 'Giriş yap', exact: true })
  if (!(await login.isVisible())) {
    await page.getByRole('button', { name: 'Menüyü aç veya kapat' }).click()
  }
  await login.click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'İşletme hesabına giriş yap' })).toBeVisible()
})

test('landing and authentication entry points are usable', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toBeVisible()
  await page.getByRole('link', { name: 'İşletmeni kur' }).click()
  await expect(page).toHaveURL(/\/register$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('landing hero stays inside the viewport without decorative overlap', async ({ page }) => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 }
  ]) {
    await page.setViewportSize(viewport)
    await page.goto('/')

    const preview = page.getByTestId('hero-dashboard-preview')
    await expect(preview).toBeVisible()
    const box = await preview.boundingBox()

    expect(box).not.toBeNull()
    expect(box?.x).toBeGreaterThanOrEqual(0)
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(viewport.width)
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true)
  }
})

test('SPA routes return the application shell', async ({ page }) => {
  await page.goto('/app/appointments')
  await expect(page).toHaveURL(/\/login$/)

  await page.goto('/business/demo')
  await expect(page.getByRole('heading', { name: 'İşletme özeti' })).toBeVisible()
})

test('team schedule shows the branch and keeps demo removal disabled', async ({ page }) => {
  await page.goto('/business/demo/team')
  await expect(page.getByText('Merkez Şube · Pazartesi · 09:00–18:00')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Çalışma saatini kaldır' })).toBeDisabled()
})

test('dashboard navigation exposes working actions instead of disabled placeholders', async ({
  page
}) => {
  await page.goto('/business/demo')

  await expect(page.getByRole('link', { name: 'Randevuları yönet' })).toHaveAttribute(
    'href',
    '/business/demo/appointments'
  )
  await expect(page.getByRole('link', { name: 'Takvimi aç' })).toHaveAttribute(
    'href',
    '/business/demo/appointments'
  )
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    await expect(page.getByRole('button', { name: 'Menü' })).toBeEnabled()
  } else {
    await expect(page.getByRole('link', { name: 'Takvim' }).first()).toBeVisible()
  }
})

test('all demo business routes render without runtime, database, or overflow errors', async ({
  page
}) => {
  const runtimeErrors: string[] = []
  const databaseErrors: string[] = []

  page.on('pageerror', (error) => runtimeErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') runtimeErrors.push(message.text())
  })
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url().includes('supabase.co')) {
      databaseErrors.push(`${response.status()} ${response.url()}`)
    }
  })

  const routes = [
    '/business/demo',
    '/business/demo/catalog',
    '/business/demo/team',
    '/business/demo/settings',
    '/business/demo/appointments',
    '/business/demo/customers',
    '/business/demo/operations',
    '/business/demo/growth'
  ]

  for (const route of routes) {
    await page.goto(route)
    await expect(page.locator('main')).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true)
  }

  expect(runtimeErrors).toEqual([])
  expect(databaseErrors).toEqual([])
})

test('PWA manifest declares standalone identity and icons', async ({ request }) => {
  const response = await request.get('/manifest.webmanifest')
  expect(response.ok()).toBeTruthy()
  const manifest = (await response.json()) as {
    name?: string
    display?: string
    icons?: Array<{ sizes?: string }>
  }
  expect(manifest.name).toBe('Alley Randevu')
  expect(manifest.display).toBe('standalone')
  expect(manifest.icons?.some((icon) => icon.sizes === '512x512')).toBeTruthy()
})

test('service worker is generated and reachable', async ({ request }) => {
  const response = await request.get('/sw.js')
  expect(response.ok()).toBeTruthy()
  expect(await response.text()).toContain('precacheAndRoute')
})
