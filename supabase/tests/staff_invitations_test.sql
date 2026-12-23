begin;
select plan(7);

insert into auth.users (id, email, email_confirmed_at) values
  ('81111111-1111-1111-1111-111111111111', 'invite-owner@example.test', now()),
  ('82222222-2222-2222-2222-222222222222', 'invite-staff@example.test', now()),
  ('83333333-3333-3333-3333-333333333333', 'invite-other@example.test', now());

set local request.jwt.claim.sub = '81111111-1111-1111-1111-111111111111';
insert into public.businesses (id, created_by, name, slug) values
  ('81000000-0000-0000-0000-000000000001', '81111111-1111-1111-1111-111111111111',
   'Invitation test', 'staff-invitation-test');
insert into public.branches (id, business_id, name, slug) values
  ('81000000-0000-0000-0000-000000000002', '81000000-0000-0000-0000-000000000001',
   'Main Branch', 'main');
insert into public.staff_profiles (id, business_id, display_name) values
  ('81000000-0000-0000-0000-000000000003', '81000000-0000-0000-0000-000000000001', 'Invite Staff'),
  ('81000000-0000-0000-0000-000000000004', '81000000-0000-0000-0000-000000000001', 'Other Staff');

set local role authenticated;
select set_config('test.staff_invite', public.create_staff_invitation(
  '81000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000003',
  'INVITE-STAFF@example.test')::text, true);

set local request.jwt.claim.sub = '83333333-3333-3333-3333-333333333333';
select throws_ok(
  $$select public.accept_staff_invitation(current_setting('test.staff_invite')::uuid)$$,
  '42501', 'Invitation unavailable', 'a different verified account cannot accept'
);

set local request.jwt.claim.sub = '82222222-2222-2222-2222-222222222222';
select is(public.accept_staff_invitation(current_setting('test.staff_invite')::uuid),
  '81000000-0000-0000-0000-000000000001'::uuid, 'the invited account joins the business');
select is(public.accept_staff_invitation(current_setting('test.staff_invite')::uuid),
  '81000000-0000-0000-0000-000000000001'::uuid, 'acceptance can be safely retried');
select throws_ok($$select public.create_staff_invitation(
  '81000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000004',
  'invite-other@example.test')$$, '42501', 'Staff management permission required',
  'regular staff cannot issue invitations');
select lives_ok($$insert into public.staff_working_hours
  (business_id, branch_id, staff_id, weekday, starts_at, ends_at) values
  ('81000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000002',
  '81000000-0000-0000-0000-000000000003', 1, '09:00', '17:00')$$, 'staff inserts own hours');
select throws_ok($$insert into public.staff_working_hours
  (business_id, branch_id, staff_id, weekday, starts_at, ends_at) values
  ('81000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000002',
  '81000000-0000-0000-0000-000000000004', 1, '09:00', '17:00')$$, '42501', null,
  'staff cannot insert another profile hours');
select throws_ok($$update public.staff_working_hours
  set staff_id = '81000000-0000-0000-0000-000000000004'
  where staff_id = '81000000-0000-0000-0000-000000000003'$$, '42501', null,
  'staff cannot reassign an owned schedule row to another profile');

select * from finish();
rollback;
