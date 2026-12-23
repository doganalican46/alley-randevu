import { getSupabaseClient } from '@/integrations/supabase/client'

export async function createStaffInvitation(businessId: string, staffId: string, email: string) {
  const client = getSupabaseClient()
  if (!client) throw new Error('Supabase unavailable')
  const { data, error } = await client.rpc('create_staff_invitation', {
    target_business_id: businessId,
    target_staff_id: staffId,
    invite_email: email
  })
  if (error || !data) throw error ?? new Error('Invitation unavailable')
  return data
}

export async function acceptStaffInvitation(invitationId: string) {
  const client = getSupabaseClient()
  if (!client) throw new Error('Supabase unavailable')
  const { data, error } = await client.rpc('accept_staff_invitation', {
    invitation_id: invitationId
  })
  if (error || !data) throw error ?? new Error('Invitation unavailable')
  return data
}
