begin;
select plan(13);

insert into auth.users (id, email, email_confirmed_at) values
  ('ea100000-0000-0000-0000-000000000001', 'mail-owner@example.test', now()),
  ('ea100000-0000-0000-0000-000000000002', 'mail-customer@example.test', now());
set local request.jwt.claim.sub = 'ea100000-0000-0000-0000-000000000001';
insert into public.businesses (id, created_by, name, slug) values
  ('ea100000-0000-0000-0000-000000000003', 'ea100000-0000-0000-0000-000000000001',
   'Email Business', 'email-business');
insert into public.branches (id,business_id,name,slug) values
  ('ea100000-0000-0000-0000-000000000004','ea100000-0000-0000-0000-000000000003','Main Branch','main');

insert into public.appointments (
  id, business_id, branch_id, customer_id, status, starts_at, ends_at,
  customer_name_snapshot, customer_email_snapshot
) values (
  'ea100000-0000-0000-0000-000000000005','ea100000-0000-0000-0000-000000000003',
  'ea100000-0000-0000-0000-000000000004','ea100000-0000-0000-0000-000000000002','CONFIRMED',
  now() + interval '2 days', now() + interval '2 days 30 minutes', 'Test Customer',
  'mail-customer@example.test'
);
select is((select count(*) from public.notification_outbox
  where appointment_id='ea100000-0000-0000-0000-000000000005'
    and event_key='appointment_mail_confirmed'),1::bigint,'one confirmation for automatic approval');
select is((select count(*) from public.notification_outbox
  where appointment_id='ea100000-0000-0000-0000-000000000005' and event_key like 'appointment_mail_reminder_%'
    and next_attempt_at = now() + interval '1 day'),1::bigint,'reminder is scheduled 24 hours before');

update public.appointments set status='CONFIRMED' where id='ea100000-0000-0000-0000-000000000005';
select is((select count(*) from public.notification_outbox
  where appointment_id='ea100000-0000-0000-0000-000000000005'
    and event_key='appointment_mail_confirmed'),1::bigint,'a repeated update does not duplicate confirmation');

update public.appointments set starts_at=starts_at+interval '2 hours', ends_at=ends_at+interval '2 hours'
where id='ea100000-0000-0000-0000-000000000005';
select is((select count(*) from public.notification_outbox
  where appointment_id='ea100000-0000-0000-0000-000000000005'
    and status='pending' and event_key like 'appointment_mail_rescheduled_%'),1::bigint,'time change is queued');
select is((select count(*) from public.notification_outbox
  where appointment_id='ea100000-0000-0000-0000-000000000005'
    and status='pending' and event_key like 'appointment_mail_reminder_%'
    and next_attempt_at=now()+interval '1 day 2 hours'),1::bigint,'the new time replaces the reminder');

update public.appointments set status='CANCELLED' where id='ea100000-0000-0000-0000-000000000005';
select is((select count(*) from public.notification_outbox
  where appointment_id='ea100000-0000-0000-0000-000000000005' and status='pending'
    and email_deliver_before is not null),1::bigint,'only the cancellation message stays pending');
select is((select count(*) from public.notification_outbox
  where appointment_id='ea100000-0000-0000-0000-000000000005' and event_key='appointment_mail_cancelled'),
  1::bigint,'one cancellation was created');

-- Replace the HTTP boundary inside this rollback-only test. No request leaves Supabase.
select vault.create_secret('synthetic-test-value', 'appointment_resend_api_key');
create or replace function private.send_appointment_email(job public.notification_outbox, resend_key text)
returns integer language sql set search_path = '' as $$ select 200 $$;

select is(private.process_appointment_email_queue('mail-customer@example.test'),1,
  'first invocation records a durable delivery claim');
select is(private.process_appointment_email_queue('mail-customer@example.test'),0,
  'the worker consumes a success without dispatching the job again');
select is(private.process_appointment_email_queue('mail-customer@example.test'),0,
  'running the worker twice does not dispatch the sent job');
select is((select attempts from public.notification_outbox
  where appointment_id='ea100000-0000-0000-0000-000000000005' and event_key='appointment_mail_cancelled'
    and status='sent'),1,'the delivery remains sent with one attempt');
set local role authenticated;
select throws_ok($$select private.process_appointment_email_queue()$$, '42501', null,
  'an application role cannot dispatch queued mail');
select throws_ok($$select private.send_appointment_email(null, '')$$, '42501', null,
  'an application role cannot call the Resend transport');
reset role;

select * from finish();
rollback;
