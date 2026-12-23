import { createClient } from '@supabase/supabase-js'
import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import type { Database } from '../../src/integrations/supabase/database.types'

const url = process.env.STAFF_E2E_SUPABASE_URL
const key = process.env.STAFF_E2E_SUPABASE_KEY

test('owner invites an employee who can edit only their own schedule', async ({ browser }) => {
  test.skip(!url || !key, 'Requires the isolated Supabase integration environment')
  if (
    !url ||
    !key ||
    !['http://127.0.0.1:54321', 'http://127.0.0.1:55421'].includes(new URL(url).origin)
  ) {
    throw new Error('Staff fixtures require loopback Supabase')
  }
  const makeClient = () => createClient<Database>(url, key, { auth: { persistSession: false } })
  const owner = makeClient()
  const staff = makeClient()
  const suffix = randomUUID()
  const password = 'Test-only!Staff-2026'
  const ownerEmail = 'owner-' + suffix + '@example.com'
  const staffEmail = 'staff-' + suffix + '@example.com'
  for (const [client, email] of [
    [owner, ownerEmail],
    [staff, staffEmail]
  ] as const) {
    const { data, error } = await client.auth.signUp({ email, password })
    expect(error).toBeNull()
    expect(data.session).toBeTruthy()
  }
  const { data: businessId, error: businessError } = await owner.rpc('create_business', {
    business_name: 'Test İşletmesi',
    business_slug: 'staff-test-' + suffix,
    branch_name: 'Test Şubesi'
  })
  expect(businessError).toBeNull()
  if (!businessId) throw new Error('Business was not created')
  const { data: profiles, error: profileError } = await owner
    .from('staff_profiles')
    .insert([
      { business_id: businessId, display_name: 'Davetli Çalışan' },
      { business_id: businessId, display_name: 'Diğer Çalışan' }
    ])
    .select('id, display_name')
  expect(profileError).toBeNull()
  const otherId = profiles?.find((profile) => profile.display_name === 'Diğer Çalışan')?.id
  if (!otherId) throw new Error('Second profile was not created')
  const { data: branch, error: branchError } = await owner
    .from('branches')
    .select('id')
    .eq('business_id', businessId)
    .single()
  expect(branchError).toBeNull()
  if (!branch) throw new Error('Branch was not created')
  const { data: otherHour, error: otherHourError } = await owner
    .from('staff_working_hours')
    .insert({
      business_id: businessId,
      staff_id: otherId,
      branch_id: branch.id,
      weekday: 1,
      starts_at: '09:00',
      ends_at: '17:00'
    })
    .select('id')
    .single()
  expect(otherHourError).toBeNull()
  if (!otherHour) throw new Error('Second schedule was not created')

  async function login(page: Page, email: string) {
    await page.locator('input[type=email]').fill(email)
    await page.locator('input[type=password]').fill(password)
    await page.getByRole('button', { name: 'Giriş yap', exact: true }).click()
  }

  const ownerPage = await browser.newPage()
  await ownerPage.goto('/login')
  await login(ownerPage, ownerEmail)
  await expect(ownerPage).toHaveURL(new RegExp('/business/' + businessId + '$'))
  await ownerPage.goto('/business/' + businessId + '/team')
  const card = ownerPage.locator('article').filter({ hasText: 'Davetli Çalışan' })
  await card.getByLabel('Çalışanın e-postası').fill(staffEmail)
  await card.getByRole('button', { name: 'Davet bağlantısı oluştur' }).click()
  const inviteLink = card.getByLabel('Davet bağlantısı')
  await expect(inviteLink).toHaveValue(/\/staff-invite\//)

  const staffPage = await browser.newPage()
  await staffPage.goto(await inviteLink.inputValue())
  await staffPage.locator('main section').getByRole('link', { name: 'Giriş yap' }).click()
  await login(staffPage, staffEmail)
  await staffPage.getByRole('button', { name: 'Daveti kabul et' }).click()
  await expect(staffPage).toHaveURL(new RegExp('/business/' + businessId + '/team$'))
  await expect(staffPage.getByText('Diğer Çalışan', { exact: true })).toHaveCount(0)
  await staffPage.getByRole('button', { name: 'Çalışma saatini kaydet' }).click()
  await expect(staffPage.getByText(/Test Şubesi · Pazartesi · 09:00–18:00/)).toBeVisible()

  const { data: changed, error: changeError } = await staff
    .from('staff_working_hours')
    .update({ starts_at: '10:00' })
    .eq('id', otherHour.id)
    .select('id')
  expect(changeError).toBeNull()
  expect(changed).toEqual([])
  const { data: unchanged, error: readError } = await owner
    .from('staff_working_hours')
    .select('starts_at')
    .eq('id', otherHour.id)
    .single()
  expect(readError).toBeNull()
  expect(unchanged?.starts_at).toBe('09:00:00')
})
