import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, format } from 'date-fns'
import { ArrowLeft, Building2, CalendarDays, Check, UserRound } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { env } from '@/core/config/env'
import { AppError } from '@/core/errors/app-error'
import { useAuth } from '@/features/auth/auth-context'
import { authRepository } from '@/features/auth/data/auth.repository'
import { rememberCustomerReturn } from '@/features/auth/data/booking-return'
import {
  createCustomerAppointment,
  getAvailability,
  getCustomerAppointments,
  type AvailabilitySlot
} from '@/features/booking/data/booking.repository'
import { demoBusiness } from '@/features/booking/data/demo-business'
import { getPublicBusiness } from '@/features/booking/data/public-business.repository'
import { bookingContactSchema, type BookingContact } from '@/features/booking/model/booking.schema'
import { excludeCustomerConflicts } from '@/features/booking/model/customer-availability'
import {
  demoPublicBusiness,
  formatServicePrice,
  type PublicBusinessProfile
} from '@/features/booking/model/public-business'
import { PageLoader } from '@/shared/components/page-loader'

const demoTimeSlots = ['09:30', '10:00', '11:30', '13:00', '14:30', '16:00'] as const

export default function BookingPage() {
  const { slug = '' } = useParams()
  const isDemo = slug === demoBusiness.slug
  const businessQuery = useQuery({
    queryKey: ['public-business', slug],
    queryFn: () => getPublicBusiness(slug),
    enabled: env.isSupabaseConfigured && !isDemo && Boolean(slug),
    retry: false
  })
  const business = isDemo ? demoPublicBusiness : businessQuery.data

  if (!isDemo && businessQuery.isLoading) return <PageLoader />
  if (!isDemo && (!env.isSupabaseConfigured || businessQuery.isError || !business)) {
    return <BookingUnavailable slug={slug} />
  }
  if (!business) return <BookingUnavailable slug={slug} />
  return <BookingExperience key={business.slug} business={business} />
}

function BookingExperience({ business }: { business: PublicBusinessProfile }) {
  const { t, i18n } = useTranslation()
  const { user, isLoading: isAuthLoading } = useAuth()
  const navigate = useNavigate()
  const [returnParams] = useSearchParams()
  const queryClient = useQueryClient()
  const today = format(new Date(), 'yyyy-MM-dd')
  const lastDay = format(addDays(new Date(), business.maximumBookingDays), 'yyyy-MM-dd')
  const [serviceId, setServiceId] = useState(
    () =>
      business.services.find(({ id }) => id === returnParams.get('service'))?.id ??
      business.services[0]?.id ??
      ''
  )
  const [branchId, setBranchId] = useState(
    () =>
      business.branches.find(({ id }) => id === returnParams.get('branch'))?.id ??
      business.branches[0]?.id ??
      ''
  )
  const [date, setDate] = useState(() => {
    const wanted = returnParams.get('date') ?? ''
    return /^\d{4}-\d{2}-\d{2}$/.test(wanted) && wanted >= today && wanted <= lastDay
      ? wanted
      : today
  })
  const restoreSlot = useRef(true)
  const submitting = useRef(false)
  const [staffId, setStaffId] = useState('any')
  const [selectedSlot, setSelectedSlot] = useState<AvailabilitySlot | null>(null)
  const [demoTime, setDemoTime] = useState<string | null>(null)
  const [contact, setContact] = useState<BookingContact>({
    name: '',
    phone: '',
    email: user?.email ?? '',
    notes: ''
  })
  const [formError, setFormError] = useState('')
  const [contactIssues, setContactIssues] = useState<{ name?: boolean; email?: boolean }>({})
  const returnPath = `/b/${business.slug}/book?${new URLSearchParams({
    branch: branchId,
    service: serviceId,
    date,
    start: selectedSlot?.startsAt ?? '',
    staff: selectedSlot?.staffId ?? ''
  })}`
  const bookingLink = useMutation({
    mutationFn: ({ email, name }: BookingContact) => authRepository.sendBookingLink(email, name),
    onError: () => setFormError(t('booking.emailLinkError')),
    onSettled: () => {
      submitting.current = false
    }
  })

  useEffect(() => setSelectedSlot(null), [branchId, date, serviceId, staffId])
  useEffect(() => setStaffId('any'), [branchId, date, serviceId])
  useEffect(() => {
    const email = user?.email
    const name: unknown = user?.user_metadata.full_name
    if (email)
      setContact((previous) => ({
        ...previous,
        email,
        name: previous.name || (typeof name === 'string' ? name : '')
      }))
  }, [user])

  const availabilityQuery = useQuery({
    queryKey: ['availability', business.slug, branchId, serviceId, date],
    queryFn: () => getAvailability(business.slug, branchId, serviceId, date),
    enabled: !business.isDemo && Boolean(branchId && serviceId && date),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
    retry: false
  })
  const checkCustomer = !business.isDemo && Boolean(user?.id)
  const customerQuery = useQuery({
    queryKey: ['customer-appointments', user?.id],
    queryFn: () => getCustomerAppointments(user?.id ?? ''),
    enabled: checkCustomer,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
    retry: false
  })
  const availabilityError = availabilityQuery.isError || (checkCustomer && customerQuery.isError)
  const availabilityLoading =
    Boolean(branchId && serviceId && date) &&
    (!availabilityQuery.isFetchedAfterMount ||
      isAuthLoading ||
      (checkCustomer && !customerQuery.isFetchedAfterMount))
  const slots = useMemo(
    () =>
      availabilityError || availabilityLoading
        ? []
        : excludeCustomerConflicts(
            availabilityQuery.data ?? [],
            checkCustomer ? (customerQuery.data ?? []) : []
          ),
    [
      availabilityError,
      availabilityLoading,
      availabilityQuery.data,
      checkCustomer,
      customerQuery.data
    ]
  )
  useEffect(() => {
    if (!restoreSlot.current || availabilityLoading || availabilityError) return
    restoreSlot.current = false
    if (
      branchId !== returnParams.get('branch') ||
      serviceId !== returnParams.get('service') ||
      date !== returnParams.get('date')
    )
      return
    const slot = slots.find(
      (entry) =>
        entry.startsAt === returnParams.get('start') && entry.staffId === returnParams.get('staff')
    )
    if (slot) setSelectedSlot(slot)
    else if (returnParams.get('start')) setFormError(t('booking.slotTaken'))
  }, [availabilityError, availabilityLoading, branchId, date, returnParams, serviceId, slots, t])
  const slotStillAvailable = Boolean(
    selectedSlot &&
    slots.some(
      (slot) => slot.staffId === selectedSlot.staffId && slot.startsAt === selectedSlot.startsAt
    )
  )
  useEffect(() => {
    if (selectedSlot && !availabilityLoading && !availabilityError && !slotStillAvailable) {
      setSelectedSlot(null)
      setFormError(t('booking.slotTaken'))
    }
  }, [availabilityError, availabilityLoading, selectedSlot, slotStillAvailable, t])
  const staffOptions = useMemo(
    () => Array.from(new Map(slots.map((slot) => [slot.staffId, slot.staffName])).entries()),
    [slots]
  )
  useEffect(() => {
    if (
      !availabilityLoading &&
      !availabilityError &&
      staffId !== 'any' &&
      !staffOptions.some(([id]) => id === staffId)
    ) {
      setStaffId('any')
    }
  }, [availabilityError, availabilityLoading, staffId, staffOptions])
  const visibleSlots =
    staffId === 'any'
      ? Array.from(new Map(slots.map((slot) => [slot.startsAt, slot])).values()).sort(
          (first, second) => Date.parse(first.startsAt) - Date.parse(second.startsAt)
        )
      : slots.filter((slot) => slot.staffId === staffId)
  const selectedService = business.services.find((item) => item.id === serviceId)
  const selectedBranch = business.branches.find((item) => item.id === branchId)

  const bookingMutation = useMutation({
    mutationFn: () => {
      const parsed = bookingContactSchema.safeParse(contact)
      if (!parsed.success || !selectedSlot) throw new Error('validation')
      return createCustomerAppointment({
        businessSlug: business.slug,
        branchId,
        serviceId,
        slot: selectedSlot,
        contact: parsed.data
      })
    },
    onSuccess: (appointmentId) => {
      void queryClient.invalidateQueries({ queryKey: ['customer-appointments'] })
      void queryClient.invalidateQueries({ queryKey: ['availability'] })
      navigate(`/app/appointments?created=${appointmentId}`, { replace: true })
    },
    onError: (error) => {
      submitting.current = false
      if (error instanceof AppError && error.code === 'APPOINTMENT_CONFLICT') {
        setSelectedSlot(null)
        void availabilityQuery.refetch()
        setFormError(t('booking.slotTaken'))
      } else {
        setFormError(t('booking.createError'))
      }
    }
  })

  function submitBooking() {
    if (submitting.current || business.isDemo || bookingLink.isPending) return
    const result = bookingContactSchema.safeParse(contact)
    if (!selectedSlot || !slotStillAvailable || !result.success) {
      const keys = result.success ? [] : result.error.issues.map((issue) => issue.path[0])
      setContactIssues({ name: keys.includes('name'), email: keys.includes('email') })
      return setFormError(t('booking.contactInvalid'))
    }
    setContactIssues({})
    setFormError('')
    submitting.current = true
    if (!user) {
      rememberCustomerReturn(returnPath)
      bookingLink.mutate(result.data)
      return
    }
    bookingMutation.mutate()
  }

  const slotTime = (slot: AvailabilitySlot) =>
    new Intl.DateTimeFormat(i18n.language, {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: business.timezone
    }).format(new Date(slot.startsAt))

  return (
    <section className="px-5 py-10 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <Link
          to={`/b/${business.slug}`}
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-indigo-600 dark:text-slate-300"
        >
          <ArrowLeft className="size-4" /> {t('booking.back')}
        </Link>
        <div className="mt-7 grid gap-8 lg:grid-cols-[1fr_320px]">
          <div className="space-y-6">
            <header>
              <span className="demo-pill">
                {business.isDemo ? t('booking.demoBadge') : t('booking.liveCatalogBadge')}
              </span>
              <h1 className="mt-3 text-3xl font-black">{t('booking.title')}</h1>
              <p className="mt-2 text-slate-500">{business.name}</p>
            </header>

            <BookingSection icon={Check} title={t('booking.chooseService')}>
              <div className="grid gap-3 sm:grid-cols-3">
                {business.services.map((service) => (
                  <ChoiceButton
                    key={service.id}
                    active={serviceId === service.id}
                    onClick={() => setServiceId(service.id)}
                    title={service.name}
                    detail={`${t('booking.duration', { count: service.durationMinutes })} · ${formatServicePrice(service, i18n.language)}`}
                  />
                ))}
                {business.services.length === 0 && (
                  <EmptySelection text={t('booking.noServices')} />
                )}
              </div>
            </BookingSection>

            {business.branches.length !== 1 && (
              <BookingSection icon={Building2} title={t('booking.chooseBranch')}>
                <div className="grid gap-3 sm:grid-cols-3">
                  {business.branches.map((branch) => (
                    <ChoiceButton
                      key={branch.id}
                      active={branchId === branch.id}
                      onClick={() => setBranchId(branch.id)}
                      title={branch.name}
                      detail={branch.addressLine || t('booking.onlineOrUnspecified')}
                    />
                  ))}
                  {business.branches.length === 0 && (
                    <EmptySelection text={t('booking.noBranches')} />
                  )}
                </div>
              </BookingSection>
            )}

            <BookingSection icon={CalendarDays} title={t('booking.dateAndTime')}>
              {business.isDemo ? (
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                  {demoTimeSlots.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      aria-pressed={demoTime === slot}
                      className={`time-slot ${demoTime === slot ? 'time-slot-active' : ''}`}
                      onClick={() => setDemoTime(slot)}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  <label className="mb-5 block max-w-xs">
                    <span className="mb-2 block text-sm font-bold">{t('booking.chooseDate')}</span>
                    <span className="form-input-wrap">
                      <input
                        className="form-input"
                        type="date"
                        min={today}
                        max={lastDay}
                        value={date}
                        onChange={(event) => setDate(event.target.value)}
                      />
                    </span>
                  </label>
                  {availabilityLoading && !availabilityError && (
                    <p className="text-sm text-slate-500">{t('booking.loadingAvailability')}</p>
                  )}
                  {availabilityError && (
                    <div role="alert" className="space-y-2">
                      <p className="text-sm font-bold text-red-600">
                        {t('booking.availabilityError')}
                      </p>
                      <button
                        type="button"
                        className="button button-ghost"
                        onClick={() => {
                          void availabilityQuery.refetch()
                          if (checkCustomer) void customerQuery.refetch()
                        }}
                      >
                        {t('booking.retry')}
                      </button>
                    </div>
                  )}
                  {!availabilityLoading && !availabilityError && slots.length === 0 && (
                    <EmptySelection text={t('booking.noAvailability')} />
                  )}
                  {slots.length > 0 && (
                    <>
                      {staffOptions.length > 1 && (
                        <div className="mb-4 flex flex-wrap gap-2">
                          <button
                            type="button"
                            aria-pressed={staffId === 'any'}
                            className={`button ${staffId === 'any' ? 'button-primary' : 'button-ghost'}`}
                            onClick={() => setStaffId('any')}
                          >
                            {t('booking.firstAvailable')}
                          </button>
                          {staffOptions.map(([id, name]) => (
                            <button
                              key={id}
                              type="button"
                              aria-pressed={staffId === id}
                              className={`button ${staffId === id ? 'button-primary' : 'button-ghost'}`}
                              onClick={() => setStaffId(id)}
                            >
                              {name}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {visibleSlots.map((slot) => (
                          <button
                            key={`${slot.staffId}-${slot.startsAt}`}
                            type="button"
                            aria-pressed={
                              selectedSlot?.staffId === slot.staffId &&
                              selectedSlot.startsAt === slot.startsAt
                            }
                            className={`time-slot ${selectedSlot?.staffId === slot.staffId && selectedSlot.startsAt === slot.startsAt ? 'time-slot-active' : ''}`}
                            onClick={() => {
                              setSelectedSlot(slot)
                              setFormError('')
                            }}
                          >
                            {slotTime(slot)}
                            {(staffId !== 'any' || staffOptions.length > 1) && (
                              <span className="block text-xs">{slot.staffName}</span>
                            )}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
            </BookingSection>

            {!business.isDemo && selectedSlot && (
              <BookingSection icon={UserRound} title={t('booking.contactTitle')}>
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <ContactInput
                      label={t('booking.name')}
                      value={contact.name}
                      autoComplete="name"
                      error={contactIssues.name ? t('booking.invalidName') : undefined}
                      maxLength={120}
                      onChange={(name) => setContact({ ...contact, name })}
                    />
                    <ContactInput
                      label={t('booking.email')}
                      type="email"
                      autoComplete="email"
                      error={contactIssues.email ? t('booking.invalidEmail') : undefined}
                      maxLength={254}
                      value={contact.email}
                      readOnly={Boolean(user?.email)}
                      onChange={(email) => setContact({ ...contact, email })}
                    />
                  </div>
                  {user ? (
                    <details className="mt-4">
                      <summary className="cursor-pointer font-semibold">
                        {t('booking.optionalContact')}
                      </summary>
                      <div className="mt-3 grid gap-4 sm:grid-cols-2">
                        <ContactInput
                          label={t('booking.phone')}
                          value={contact.phone}
                          type="tel"
                          autoComplete="tel"
                          maxLength={30}
                          onChange={(phone) => setContact({ ...contact, phone })}
                        />
                        <ContactInput
                          label={t('booking.notes')}
                          value={contact.notes}
                          maxLength={1000}
                          onChange={(notes) => setContact({ ...contact, notes })}
                        />
                      </div>
                    </details>
                  ) : (
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {t('booking.emailLinkHint')}
                    </p>
                  )}
                </>
              </BookingSection>
            )}
          </div>

          <aside className="panel h-fit lg:sticky lg:top-28">
            <h2 className="text-lg font-black">{t('booking.summary')}</h2>
            <dl className="mt-6 space-y-4 text-sm">
              <SummaryRow label={t('booking.service')} value={selectedService?.name ?? '—'} />
              <SummaryRow label={t('booking.branch')} value={selectedBranch?.name ?? '—'} />
              <SummaryRow
                label={t('booking.staff')}
                value={selectedSlot?.staffName ?? t('booking.firstAvailable')}
              />
              <SummaryRow
                label={t('booking.date')}
                value={
                  business.isDemo
                    ? t('booking.demoDateShort')
                    : date
                      ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
                          new Date(`${date}T12:00:00`)
                        )
                      : '—'
                }
              />
              <SummaryRow
                label={t('booking.time')}
                value={
                  business.isDemo ? (demoTime ?? '—') : selectedSlot ? slotTime(selectedSlot) : '—'
                }
              />
            </dl>
            <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-5 dark:border-slate-700">
              <span className="font-bold">{t('booking.total')}</span>
              <span className="text-2xl font-black text-indigo-600">
                {selectedService ? formatServicePrice(selectedService, i18n.language) : '—'}
              </span>
            </div>
            <button
              type="button"
              className="button button-primary button-large mt-6 w-full"
              disabled={
                business.isDemo ||
                !slotStillAvailable ||
                isAuthLoading ||
                bookingMutation.isPending ||
                bookingLink.isPending
              }
              onClick={submitBooking}
            >
              {business.isDemo || user
                ? t(bookingMutation.isPending ? 'booking.creating' : 'booking.confirm')
                : t(bookingLink.isPending ? 'booking.emailLinkSending' : 'booking.emailLinkSend')}
            </button>
            {!user && bookingLink.isSuccess && (
              <p role="status" className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                {t('booking.emailLinkSent')}
              </p>
            )}
            {!business.isDemo && !selectedSlot && (
              <p className="mt-3 text-center text-sm text-slate-600 dark:text-slate-300">
                {t('booking.chooseTimeHint')}
              </p>
            )}
            {business.isDemo && (
              <p className="mt-3 text-center text-xs text-amber-700">
                {t('booking.demoWriteDisabled')}
              </p>
            )}
            {formError && (
              <p role="alert" className="mt-3 text-sm font-bold text-red-600">
                {formError}
              </p>
            )}
          </aside>
        </div>
      </div>
    </section>
  )
}

function BookingUnavailable({ slug }: { slug: string }) {
  const { t } = useTranslation()
  return (
    <section className="grid min-h-[60vh] place-items-center px-5 text-center">
      <div>
        <CalendarDays className="mx-auto size-12 text-slate-300" />
        <h1 className="mt-4 text-2xl font-black">{t('booking.unavailableTitle')}</h1>
        <p className="mt-3 text-slate-500">{t('booking.unavailableDescription')}</p>
        <Link to={`/b/${slug}`} className="button button-primary mt-6">
          {t('booking.back')}
        </Link>
      </div>
    </section>
  )
}

function BookingSection({
  icon: Icon,
  title,
  children
}: {
  icon: typeof Check
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="panel">
      <h2 className="mb-5 flex items-center gap-3 text-lg font-black">
        <span className="grid size-9 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950">
          <Icon className="size-5" />
        </span>
        {title}
      </h2>
      {children}
    </section>
  )
}
function ChoiceButton({
  active,
  onClick,
  title,
  detail
}: {
  active: boolean
  onClick: () => void
  title: string
  detail: string
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`choice-card ${active ? 'choice-card-active' : ''}`}
      onClick={onClick}
    >
      <span className="font-black">{title}</span>
      <span className="mt-2 text-sm text-slate-500">{detail}</span>
    </button>
  )
}
function ContactInput({
  label,
  value,
  onChange,
  autoComplete,
  error,
  maxLength,
  readOnly = false,
  type = 'text'
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  autoComplete?: string
  error?: string | undefined
  maxLength: number
  readOnly?: boolean
}) {
  return (
    <label>
      <span className="mb-2 block text-sm font-bold">{label}</span>
      <span className="form-input-wrap">
        <input
          className="form-input"
          type={type}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          maxLength={maxLength}
          readOnly={readOnly}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </span>
      {error && <span className="mt-1 block text-sm font-semibold text-red-600">{error}</span>}
    </label>
  )
}
function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-bold">{value}</dd>
    </div>
  )
}
function EmptySelection({ text }: { text: string }) {
  return (
    <p className="rounded-2xl bg-slate-50 p-5 text-sm text-slate-500 dark:bg-slate-800">{text}</p>
  )
}
