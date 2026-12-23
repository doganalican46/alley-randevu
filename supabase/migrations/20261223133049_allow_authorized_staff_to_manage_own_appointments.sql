-- Check business permission before applying customer-only rules to dual-role users.
create or replace function private.change_appointment_status(
  target_appointment_id uuid,
  target_status public.appointment_status,
  target_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  selected_appointment public.appointments%rowtype;
  cancellation_hours integer;
  staff_allowed boolean;
begin
  if caller_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  select appointment.*
    into selected_appointment
  from public.appointments appointment
  where appointment.id = target_appointment_id
  for update;

  if not found then
    raise exception 'APPOINTMENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  select business.cancellation_notice_hours
    into cancellation_hours
  from public.businesses business
  where business.id = selected_appointment.business_id;

  staff_allowed :=
    private.has_business_permission(selected_appointment.business_id, 'appointments.update')
    or (
      target_status = 'CANCELLED'
      and private.has_business_permission(
        selected_appointment.business_id,
        'appointments.cancel'
      )
    );

  if not staff_allowed then
    if selected_appointment.customer_id is distinct from caller_id then
      raise exception 'APPOINTMENT_ACCESS_DENIED' using errcode = '42501';
    end if;

    if target_status <> 'CANCELLED' then
      raise exception 'CUSTOMER_STATUS_FORBIDDEN' using errcode = '42501';
    end if;

    if selected_appointment.starts_at <
      now() + make_interval(hours => cancellation_hours) then
      raise exception 'CANCELLATION_WINDOW_CLOSED' using errcode = 'P0001';
    end if;
  end if;

  perform set_config('app.change_reason', coalesce(target_reason, ''), true);

  update public.appointments
  set status = target_status
  where id = target_appointment_id;
end;
$$;
