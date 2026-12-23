-- Multiple employees can await invitations while each linked account stays unique.
alter table public.staff_profiles drop constraint staff_profiles_business_id_user_id_key;
alter table public.staff_profiles add unique (business_id, user_id);

create table private.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  staff_id uuid not null,
  email text not null,
  expires_at timestamptz not null default (now() + interval '48 hours'),
  accepted_by uuid references auth.users(id) on delete cascade,
  unique (business_id, staff_id),
  foreign key (business_id, staff_id)
    references public.staff_profiles(business_id, id) on delete cascade
);
alter table private.staff_invitations enable row level security;
revoke all on private.staff_invitations from public, anon, authenticated;

create function private.create_staff_invitation(
  target_business_id uuid, target_staff_id uuid, invite_email text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  invitation_id uuid;
  normalized_email text := lower(btrim(invite_email));
begin
  if auth.uid() is null or not private.has_business_permission(target_business_id, 'staff.manage') then
    raise exception 'Staff management permission required' using errcode = '42501';
  end if;
  if normalized_email is null or length(normalized_email) > 254
      or normalized_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Invalid invitation email' using errcode = '22023';
  end if;
  perform 1 from public.staff_profiles s
    where s.business_id = target_business_id and s.id = target_staff_id
      and s.is_active and s.user_id is null for update;
  if not found then
    raise exception 'Staff profile unavailable' using errcode = '42501';
  end if;
  insert into private.staff_invitations (business_id, staff_id, email)
  values (target_business_id, target_staff_id, normalized_email)
  on conflict (business_id, staff_id) do update
    set id = gen_random_uuid(), email = excluded.email,
        expires_at = excluded.expires_at, accepted_by = null
  returning id into invitation_id;
  return invitation_id;
end;
$$;

create function private.accept_staff_invitation(invitation_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  invitation private.staff_invitations%rowtype;
  account_id uuid := auth.uid();
  linked_user uuid;
begin
  select * into invitation from private.staff_invitations i where i.id = invitation_id;
  if not found or account_id is null then
    raise exception 'Invitation unavailable' using errcode = '42501';
  end if;
  select user_id into linked_user from public.staff_profiles s
    where s.business_id = invitation.business_id and s.id = invitation.staff_id and s.is_active
    for update;
  if not found then
    raise exception 'Invitation unavailable' using errcode = '42501';
  end if;
  select * into invitation from private.staff_invitations i where i.id = invitation_id for update;
  if not found or not exists (
    select 1 from auth.users u where u.id = account_id
      and lower(u.email) = invitation.email and u.email_confirmed_at is not null
  ) then
    raise exception 'Invitation unavailable' using errcode = '42501';
  end if;
  if linked_user = account_id and invitation.accepted_by = account_id and exists (
    select 1 from public.business_members m where m.business_id = invitation.business_id
      and m.user_id = account_id and m.is_active
  ) then
    return invitation.business_id;
  end if;
  if linked_user is not null or invitation.accepted_by is not null or invitation.expires_at <= now() then
    raise exception 'Invitation unavailable' using errcode = '42501';
  end if;
  insert into public.business_members (business_id, user_id, role)
  values (invitation.business_id, account_id, 'staff')
  on conflict (business_id, user_id) do nothing;
  if not exists (
    select 1 from public.business_members m where m.business_id = invitation.business_id
      and m.user_id = account_id and m.is_active
  ) then
    raise exception 'Invitation unavailable' using errcode = '42501';
  end if;
  update public.staff_profiles set user_id = account_id
    where business_id = invitation.business_id and id = invitation.staff_id;
  update private.staff_invitations set accepted_by = account_id where id = invitation_id;
  return invitation.business_id;
end;
$$;

create function public.create_staff_invitation(
  target_business_id uuid, target_staff_id uuid, invite_email text
) returns uuid language sql security invoker set search_path = '' as $$
  select private.create_staff_invitation(target_business_id, target_staff_id, invite_email);
$$;
create function public.accept_staff_invitation(invitation_id uuid)
returns uuid language sql security invoker set search_path = '' as $$
  select private.accept_staff_invitation(invitation_id);
$$;
revoke all on function private.create_staff_invitation(uuid, uuid, text),
  private.accept_staff_invitation(uuid), public.create_staff_invitation(uuid, uuid, text),
  public.accept_staff_invitation(uuid) from public, anon, authenticated;
grant execute on function private.create_staff_invitation(uuid, uuid, text),
  private.accept_staff_invitation(uuid), public.create_staff_invitation(uuid, uuid, text),
  public.accept_staff_invitation(uuid) to authenticated;

create function private.owns_staff_profile(target_business_id uuid, target_staff_id uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select private.is_business_member(target_business_id) and exists (
    select 1 from public.staff_profiles s
    where s.business_id = target_business_id and s.id = target_staff_id
      and s.is_active and s.user_id = (select auth.uid())
  );
$$;
revoke all on function private.owns_staff_profile(uuid, uuid) from public, anon, authenticated;
grant execute on function private.owns_staff_profile(uuid, uuid) to authenticated;

create policy staff_working_hours_own_insert on public.staff_working_hours
for insert to authenticated with check (private.owns_staff_profile(business_id, staff_id));
create policy staff_working_hours_own_update on public.staff_working_hours
for update to authenticated using (private.owns_staff_profile(business_id, staff_id))
with check (private.owns_staff_profile(business_id, staff_id));
create policy staff_working_hours_own_delete on public.staff_working_hours
for delete to authenticated using (private.owns_staff_profile(business_id, staff_id));
