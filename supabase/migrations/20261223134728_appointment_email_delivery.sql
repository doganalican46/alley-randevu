-- Transactional booking emails use their own event namespace. Legacy SMS and campaign rows
-- stay outside this worker.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
create extension if not exists supabase_vault with schema vault;

-- pg_net briefly stores authorization headers before dispatching a request.
revoke usage on schema net from public, anon, authenticated;
revoke all on net.http_request_queue, net._http_response from public, anon, authenticated;

alter table public.notification_outbox
  add column email_request_id bigint,
  add column email_first_attempt_at timestamptz,
  add column email_attempted_at timestamptz,
  add column email_deliver_before timestamptz;

create index appointment_mail_due_idx
  on public.notification_outbox (next_attempt_at, id)
  where channel = 'email' and email_deliver_before is not null
    and status in ('pending', 'processing');

create function private.queue_appointment_email(
  appointment public.appointments, kind text, due_at timestamptz, expires_at timestamptz
)
returns void language plpgsql set search_path = '' as $$
declare
  address text;
  business public.businesses%rowtype;
  subject_line text;
  message_text text;
  event_name text := 'appointment_mail_' || kind;
begin
  if due_at >= expires_at or expires_at <= now() then return; end if;

  -- Use the address verified by this appointment's actual customer account.
  select lower(btrim(u.email)) into address
  from auth.users u
  where u.id = appointment.customer_id and u.email_confirmed_at is not null
    and lower(btrim(u.email)) = lower(btrim(appointment.customer_email_snapshot));

  if address is null then return; end if;

  select * into strict business from public.businesses where id = appointment.business_id;
  subject_line := case kind
    when 'confirmed' then 'Randevunuz onaylandı'
    when 'rescheduled' then 'Randevu saatiniz değişti'
    when 'cancelled' then 'Randevunuz iptal edildi'
    when 'reminder' then 'Randevu hatırlatması'
  end;

  if kind in ('rescheduled', 'reminder') then
    event_name := event_name || '_' || replace(gen_random_uuid()::text, '-', '');
  end if;

  message_text := subject_line || E'\n\nİşletme: ' || business.name ||
    E'\nTarih ve saat: ' || to_char(appointment.starts_at at time zone business.timezone, 'DD.MM.YYYY HH24:MI') ||
    ' (' || business.timezone || ')' ||
    E'\n\nRandevularınızı görüntüleyin: https://alley-randevu.netlify.app/app/appointments';

  insert into public.notification_outbox (
    business_id, appointment_id, event_key, channel, recipient, payload,
    next_attempt_at, email_deliver_before
  ) values (
    appointment.business_id, appointment.id, event_name, 'email', address,
    jsonb_build_object('subject', subject_line, 'text', message_text, 'starts_at', appointment.starts_at),
    due_at, expires_at
  )
  on conflict (appointment_id, event_key, channel) do nothing;
end;
$$;
revoke all on function private.queue_appointment_email(public.appointments,text,timestamptz,timestamptz)
  from public, anon, authenticated;

create function private.enqueue_transactional_appointment_emails()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  reminder_at timestamptz;
  schedule_changed boolean := false;
  became_confirmed boolean;
begin
  if tg_op = 'UPDATE' then
    schedule_changed := old.starts_at is distinct from new.starts_at;
    if not schedule_changed and old.status = new.status then return new; end if;
  end if;

  became_confirmed := new.status = 'CONFIRMED' and
    (tg_op = 'INSERT' or old.status is distinct from new.status);

  if schedule_changed or new.status <> 'CONFIRMED' then
    update public.notification_outbox
    set status = 'cancelled', processed_at = now()
    where appointment_id = new.id and business_id = new.business_id
      and status = 'pending' and email_deliver_before is not null
      and (event_key like 'appointment_mail_reminder_%'
        or event_key like 'appointment_mail_rescheduled_%'
        or event_key = 'appointment_mail_confirmed');
  end if;

  if became_confirmed then
    perform private.queue_appointment_email(new, 'confirmed', now(), least(new.starts_at, now() + interval '24 hours'));
  elsif schedule_changed and new.status in ('PENDING', 'CONFIRMED') then
    perform private.queue_appointment_email(new, 'rescheduled', now(), least(new.starts_at, now() + interval '24 hours'));
  elsif new.status = 'CANCELLED' and tg_op = 'UPDATE' and old.status <> new.status then
    perform private.queue_appointment_email(new, 'cancelled', now(), now() + interval '24 hours');
  end if;

  if new.status = 'CONFIRMED' and (became_confirmed or schedule_changed) then
    reminder_at := case when new.starts_at >= now() + interval '24 hours'
      then new.starts_at - interval '24 hours' else new.starts_at - interval '1 hour' end;
    if reminder_at > now() then
      perform private.queue_appointment_email(new, 'reminder', reminder_at, new.starts_at);
    end if;
  end if;

  return new;
end;
$$;
revoke all on function private.enqueue_transactional_appointment_emails()
  from public, anon, authenticated;

create trigger enqueue_transactional_appointment_emails
after insert or update of status, starts_at on public.appointments
for each row execute function private.enqueue_transactional_appointment_emails();

-- Convert only still-relevant pending confirmations for upcoming bookings.
-- Legacy rows are retained for audit and excluded by the worker.
select private.queue_appointment_email(a, 'confirmed', now(), least(a.starts_at, now() + interval '24 hours'))
from public.appointments a
where a.status = 'CONFIRMED' and a.starts_at > now()
  and exists (
    select 1 from public.notification_outbox o
    where o.business_id = a.business_id and o.appointment_id = a.id
      and o.channel = 'email' and o.status = 'pending'
      and (o.event_key = 'appointment_confirmed' or
        (o.event_key = 'appointment_created' and o.payload->>'status' = 'CONFIRMED'))
  )
  and not exists (
    select 1 from public.notification_outbox o
    where o.business_id = a.business_id and o.appointment_id = a.id
      and o.channel = 'email' and o.status = 'sent'
      and (o.event_key = 'appointment_confirmed' or
        (o.event_key = 'appointment_created' and o.payload->>'status' = 'CONFIRMED'))
  );

create function private.process_appointment_email_queue(test_recipient text default null)
returns integer language plpgsql set search_path = '' as $$
declare
  resend_key text;
  job public.notification_outbox%rowtype;
  claimed integer := 0;
begin
  -- Serializes cron and a manual smoke run in the same database.
  if not pg_try_advisory_xact_lock(1276143301) then return 0; end if;

  update public.notification_outbox o
  set status = case
      when r.status_code between 200 and 299 then 'sent'
      when (r.status_code in (408, 409, 429) or r.status_code >= 500
        or r.timed_out or r.error_msg is not null)
        and o.attempts < 5 and o.email_first_attempt_at + interval '23 hours' > now()
        and o.email_deliver_before > now() then 'pending'
      else 'failed'
    end::public.notification_delivery_status,
    processed_at = case when r.status_code between 200 and 299 then now() end,
    last_error = case when r.status_code between 200 and 299 then null
      else coalesce('resend_http_' || r.status_code, 'resend_transport_error') end,
    next_attempt_at = now() + make_interval(mins => greatest(2, o.attempts * 2)),
    email_request_id = null
  from net._http_response r
  where o.status = 'processing' and o.email_deliver_before is not null
    and o.email_request_id = r.id
    and (test_recipient is null or o.recipient = lower(btrim(test_recipient)));

  -- pg_net's response buffer is transient. When its outcome is unknown,
  -- use the same provider idempotency key, and stop before that key expires.
  update public.notification_outbox o
  set status = case when o.attempts < 5 and o.email_deliver_before > now()
      and o.email_first_attempt_at + interval '23 hours' > now() then 'pending' else 'failed' end
      ::public.notification_delivery_status,
    email_request_id = null, next_attempt_at = now(), last_error = 'resend_result_missing'
  where o.status = 'processing' and o.email_deliver_before is not null
    and o.email_attempted_at < now() - interval '3 minutes'
    and not exists (select 1 from net.http_request_queue q where q.id = o.email_request_id)
    and (test_recipient is null or o.recipient = lower(btrim(test_recipient)));

  update public.notification_outbox o
  set status = 'cancelled', processed_at = now(), last_error = 'expired_or_superseded'
  where o.status = 'pending' and o.email_deliver_before is not null
    and (
      o.email_deliver_before <= now()
      or not exists (
        select 1 from public.appointments a
        join auth.users u on u.id = a.customer_id
        where a.id = o.appointment_id and a.business_id = o.business_id
          and u.email_confirmed_at is not null and lower(btrim(u.email)) = o.recipient
          and ((o.event_key = 'appointment_mail_cancelled' and a.status = 'CANCELLED')
            or (a.starts_at = (o.payload->>'starts_at')::timestamptz
              and ((o.event_key like 'appointment_mail_rescheduled_%' and a.status in ('PENDING','CONFIRMED'))
                or (o.event_key not like 'appointment_mail_rescheduled_%' and a.status = 'CONFIRMED'))))
      )
    )
    and (test_recipient is null or o.recipient = lower(btrim(test_recipient)));

  select decrypted_secret into resend_key from vault.decrypted_secrets
  where name = 'appointment_resend_api_key';
  if coalesce(resend_key, '') = '' then return 0; end if;

  for job in
    select * from public.notification_outbox o
    where o.channel = 'email' and o.status = 'pending' and o.email_deliver_before > now()
      and o.next_attempt_at <= now()
      and (o.email_first_attempt_at is null or o.email_first_attempt_at + interval '23 hours' > now())
      and (o.email_first_attempt_at is not null or (
        select count(*) from public.notification_outbox sent_today
        where sent_today.email_first_attempt_at >= (date_trunc('day', now() at time zone 'UTC') at time zone 'UTC')
      ) < 80)
      and (test_recipient is null or o.recipient = lower(btrim(test_recipient)))
    order by o.next_attempt_at, o.id
    limit 1 for update skip locked
  loop
    update public.notification_outbox o
    set status = 'processing', attempts = o.attempts + 1,
      email_first_attempt_at = coalesce(o.email_first_attempt_at, now()),
      email_attempted_at = now(),
      email_request_id = net.http_post(
        url := 'https://api.resend.com/emails',
        headers := jsonb_build_object(
          'Authorization', 'Bearer ' || resend_key,
          'Content-Type', 'application/json',
          'Idempotency-Key', 'appointment-email/' || job.id::text
        ),
        body := jsonb_build_object(
          'from', 'Alley Randevu <randevu@doganalican46.dev>',
          'to', jsonb_build_array(job.recipient),
          'subject', job.payload->>'subject',
          'text', job.payload->>'text'
        ),
        timeout_milliseconds := 15000
      )
    where o.id = job.id;
    claimed := claimed + 1;
  end loop;

  return claimed;
end;
$$;
revoke all on function private.process_appointment_email_queue(text) from public, anon, authenticated;
