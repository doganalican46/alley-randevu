import {
  Bell,
  CalendarDays,
  ChevronRight,
  Clock3,
  Home,
  Menu,
  Megaphone,
  Plus,
  Search,
  Settings,
  X,
  UsersRound
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { getBusinessAppointments } from '@/features/booking/data/booking.repository'
import { getBusinessSummary } from '@/features/businesses/data/business.repository'
import { BrandMark } from '@/shared/components/brand-mark'
import { PageLoader } from '@/shared/components/page-loader'

const appointments = [
  { time: '09:30', name: 'Deniz Kaya', service: 'Saç & sakal', status: 'Onaylandı' },
  { time: '11:00', name: 'Ece Yılmaz', service: 'Saç kesimi', status: 'Bekliyor' },
  { time: '13:30', name: 'Mert Aydın', service: 'Bakım paketi', status: 'Onaylandı' }
]

export default function BusinessDashboardPage() {
  const { businessId } = useParams()
  const { t } = useTranslation()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const isDemo = businessId === 'demo'
  const businessQuery = useQuery({
    queryKey: ['business-summary', businessId],
    queryFn: () => getBusinessSummary(businessId ?? ''),
    enabled: !isDemo && Boolean(businessId),
    retry: false
  })
  const appointmentsQuery = useQuery({
    queryKey: ['business-appointments', businessId],
    queryFn: () => getBusinessAppointments(businessId ?? ''),
    enabled: !isDemo && Boolean(businessId),
    retry: false,
    refetchInterval: 60_000
  })
  const businessName = isDemo ? 'Alley Barber' : (businessQuery.data?.name ?? 'İşletme')
  const workspaceStatus = isDemo
    ? 'Demo'
    : businessQuery.data?.status === 'draft'
      ? 'Kurulum devam ediyor'
      : 'Aktif'
  const now = new Date()
  const isSameDay = (value: string) => {
    const date = new Date(value)
    return (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate()
    )
  }
  const liveAppointments = appointmentsQuery.data ?? []
  const pendingCount = liveAppointments.filter(({ status }) => status === 'PENDING').length
  const todayAppointments = liveAppointments.filter((appointment) =>
    isSameDay(appointment.startsAt)
  )
  const upcomingAppointments = liveAppointments.filter(
    (appointment) =>
      new Date(appointment.startsAt) >= now &&
      appointment.status !== 'CANCELLED' &&
      appointment.status !== 'NO_SHOW'
  )
  const visibleAppointments = isDemo
    ? appointments.map((appointment) => ({
        ...appointment,
        isPending: appointment.status === 'Bekliyor'
      }))
    : upcomingAppointments.slice(0, 3).map((appointment) => ({
        time: new Intl.DateTimeFormat('tr-TR', {
          hour: '2-digit',
          minute: '2-digit'
        }).format(new Date(appointment.startsAt)),
        name: appointment.customerName,
        service: appointment.serviceName,
        status: t(`appointments.status.${appointment.status}`),
        isPending: appointment.status === 'PENDING'
      }))
  const todayRevenue = todayAppointments
    .filter((appointment) => appointment.status === 'COMPLETED')
    .reduce((total, appointment) => total + appointment.totalAmount, 0)
  const metricValues = isDemo
    ? { appointments: '12', pending: '3', revenue: '₺8.450', occupancy: '%84' }
    : appointmentsQuery.isError
      ? { appointments: '—', pending: '—', revenue: '—', occupancy: '—' }
      : {
          appointments: String(todayAppointments.length),
          pending: String(
            todayAppointments.filter((appointment) => appointment.status === 'PENDING').length
          ),
          revenue: new Intl.NumberFormat('tr-TR', {
            style: 'currency',
            currency: 'TRY',
            maximumFractionDigits: 0
          }).format(todayRevenue),
          occupancy: String(upcomingAppointments.length)
        }
  const weeklyBars = isDemo ? [42, 68, 54, 88, 72, 96, 35] : [0, 0, 0, 0, 0, 0, 0]
  const businessInitials = businessName
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toLocaleUpperCase('tr-TR')

  if (!isDemo && businessQuery.isLoading) return <PageLoader />
  if (!isDemo && businessQuery.isError) {
    return (
      <main className="grid min-h-dvh place-items-center bg-slate-50 px-5 dark:bg-slate-950">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-black">{t('dashboard.loadError')}</h1>
          <p className="mt-3 text-slate-500">{t('dashboard.loadErrorDescription')}</p>
          <button
            type="button"
            className="button button-primary mt-6"
            onClick={() => void businessQuery.refetch()}
          >
            {t('dashboard.retry')}
          </button>
        </div>
      </main>
    )
  }

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-white p-5 lg:block dark:border-slate-800 dark:bg-slate-900">
        <BrandMark />
        <div className="mt-8 rounded-2xl bg-slate-100 p-4 dark:bg-slate-800">
          <p className="text-xs font-bold text-slate-500">Çalışma alanı</p>
          <p className="mt-1 font-black">{businessName}</p>
          <p className="mt-1 text-xs text-slate-500">
            {workspaceStatus} · {businessId}
          </p>
        </div>
        <nav className="mt-8 space-y-1">
          <SideLink icon={Home} label="Özet" to={`/business/${businessId ?? ''}`} active />
          <SideLink
            icon={CalendarDays}
            label={t('dashboard.nav.calendar')}
            to={`/business/${businessId ?? ''}/appointments`}
          />
          <SideLink
            icon={Clock3}
            label="Randevular"
            to={`/business/${businessId ?? ''}/appointments`}
          />
          <SideLink icon={UsersRound} label="Ekip" to={`/business/${businessId ?? ''}/team`} />
          <SideLink
            icon={UsersRound}
            label="Müşteriler"
            to={`/business/${businessId ?? ''}/customers`}
          />
          <SideLink
            icon={Settings}
            label="Şube ve hizmetler"
            to={`/business/${businessId ?? ''}/catalog`}
          />
          <SideLink
            icon={Settings}
            label="Ayarlar ve QR"
            to={`/business/${businessId ?? ''}/settings`}
          />
          <SideLink
            icon={Clock3}
            label="Operasyonlar"
            to={`/business/${businessId ?? ''}/operations`}
          />
          <SideLink
            icon={Megaphone}
            label={t('growth.nav')}
            to={`/business/${businessId ?? ''}/growth`}
          />
        </nav>
        <Link
          to="/"
          className="absolute bottom-6 left-6 text-sm font-bold text-slate-500 hover:text-indigo-600"
        >
          ← Siteye dön
        </Link>
      </aside>
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-18 items-center justify-between border-b border-slate-200 bg-white/90 px-5 backdrop-blur lg:px-8 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="grid size-11 place-items-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-50 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Menü"
              title={t('dashboard.openMenu')}
              onClick={() => setIsMobileMenuOpen(true)}
            >
              <Menu className="size-5" />
            </button>
            <div>
              <p className="text-xs font-bold text-indigo-600">
                {isDemo ? 'DEMO GÖRÜNÜMÜ' : 'İŞLETME PANELİ'}
              </p>
              <h1 className="font-black">İşletme özeti</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to={`/business/${businessId ?? ''}/customers`}
              className="button button-ghost"
              aria-label="Ara"
              title={t('dashboard.searchCustomers')}
            >
              <Search className="size-5" />
            </Link>
            <Link
              to={`/business/${businessId ?? ''}/appointments`}
              className="button button-ghost relative"
              aria-label={t('dashboard.pendingNotifications', { count: pendingCount })}
              title={t('dashboard.pendingNotifications', { count: pendingCount })}
            >
              <Bell className="size-5" />
              {pendingCount > 0 && !appointmentsQuery.isError && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -top-1 min-w-5 rounded-full bg-indigo-700 px-1 text-center text-xs font-bold leading-5 text-white"
                >
                  {pendingCount > 99 ? '99+' : pendingCount}
                </span>
              )}
            </Link>
            <span className="ml-1 grid size-10 place-items-center rounded-full bg-indigo-100 text-sm font-black text-indigo-700">
              {businessInitials}
            </span>
          </div>
        </header>
        <main className="mx-auto max-w-7xl p-5 pb-24 lg:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-slate-500">
                {new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long' }).format(new Date())}
              </p>
              <h2 className="mt-1 text-3xl font-black tracking-tight">
                {isDemo ? 'Günaydın, Aslı' : `${businessName} çalışma alanı hazır`}
              </h2>
            </div>
            <Link
              to={`/business/${businessId ?? ''}/appointments`}
              className="button button-primary"
            >
              <Plus className="size-4" /> {t('dashboard.manageAppointments')}
            </Link>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <DashboardMetric
              label="Bugünkü randevu"
              value={metricValues.appointments}
              detail={isDemo ? 'Geçen haftaya göre +2' : 'Henüz randevu yok'}
              tone="indigo"
            />
            <DashboardMetric
              label="Bekleyen onay"
              value={metricValues.pending}
              detail={isDemo ? 'İnceleme gerekiyor' : 'Bekleyen kayıt yok'}
              tone="amber"
            />
            <DashboardMetric
              label="Bugünkü gelir"
              value={metricValues.revenue}
              detail={isDemo ? 'Tamamlanan işlemler' : 'Henüz tahsilat yok'}
              tone="emerald"
            />
            <DashboardMetric
              label={isDemo ? t('dashboard.occupancyMetric') : t('dashboard.upcomingMetric')}
              value={metricValues.occupancy}
              detail={isDemo ? 'Bugünün kapasitesi' : t('dashboard.upcomingDetail')}
              tone="violet"
            />
          </div>
          <div className="mt-8 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="text-lg font-black">Bugünün akışı</h3>
                  <p className="mt-1 text-sm text-slate-500">Yaklaşan randevular</p>
                </div>
                <Link
                  to={`/business/${businessId ?? ''}/appointments`}
                  className="text-sm font-bold text-indigo-600"
                >
                  {t('dashboard.openCalendar')}
                </Link>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleAppointments.map((appointment) => (
                  <div key={appointment.time} className="flex items-center gap-4 py-4">
                    <span className="w-12 text-sm font-black">{appointment.time}</span>
                    <span className="grid size-10 place-items-center rounded-full bg-slate-100 text-sm font-black dark:bg-slate-800">
                      {appointment.name
                        .split(' ')
                        .map((part) => part[0])
                        .join('')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{appointment.name}</p>
                      <p className="truncate text-sm text-slate-500">{appointment.service}</p>
                    </div>
                    <span
                      className={`status-badge ${appointment.isPending ? 'status-waiting' : 'status-confirmed'}`}
                    >
                      {appointment.status}
                    </span>
                    <ChevronRight className="size-4 text-slate-400" />
                  </div>
                ))}
                {!isDemo && visibleAppointments.length === 0 && (
                  <div className="py-10 text-center">
                    <CalendarDays className="mx-auto size-8 text-slate-300" />
                    <p className="mt-3 font-bold">Henüz randevu yok</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Hizmet ve personel kurulumundan sonra randevular burada görünür.
                    </p>
                  </div>
                )}
              </div>
            </section>
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="text-lg font-black">Haftalık görünüm</h3>
                  <p className="mt-1 text-sm text-slate-500">Randevu yoğunluğu</p>
                </div>
              </div>
              <div className="mt-8 flex h-44 items-end justify-between gap-3">
                {weeklyBars.map((height, index) => (
                  <div key={index} className="flex h-full flex-1 flex-col justify-end gap-2">
                    <div
                      className="min-h-1 rounded-t-lg bg-indigo-500"
                      style={{ height: `${Math.max(height, 2)}%` }}
                    />
                    <span className="text-center text-xs font-bold text-slate-500">
                      {['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'][index]}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </main>
        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-slate-200 bg-white px-2 py-2 lg:hidden dark:border-slate-800 dark:bg-slate-900">
          <MobileLink
            icon={Home}
            label={t('dashboard.nav.summary')}
            to={`/business/${businessId ?? ''}`}
          />
          <MobileLink
            icon={CalendarDays}
            label={t('dashboard.nav.calendar')}
            to={`/business/${businessId ?? ''}/appointments`}
          />
          <MobileLink
            icon={UsersRound}
            label={t('dashboard.nav.customers')}
            to={`/business/${businessId ?? ''}/customers`}
          />
          <button
            type="button"
            className="flex flex-col items-center gap-1 py-1 text-[11px] font-bold text-slate-500"
            onClick={() => setIsMobileMenuOpen(true)}
          >
            <Menu className="size-5" />
            {t('dashboard.nav.more')}
          </button>
        </nav>
        {isMobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
            <button
              type="button"
              className="absolute inset-0 bg-slate-950/55"
              aria-label={t('dashboard.closeMenu')}
              onClick={() => setIsMobileMenuOpen(false)}
            />
            <aside className="absolute inset-y-0 left-0 w-[min(20rem,86vw)] bg-white p-5 shadow-2xl dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <BrandMark />
                <button
                  type="button"
                  className="grid size-10 place-items-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label={t('dashboard.closeMenu')}
                  onClick={() => setIsMobileMenuOpen(false)}
                >
                  <X className="size-5" />
                </button>
              </div>
              <nav className="mt-8 space-y-1" onClick={() => setIsMobileMenuOpen(false)}>
                <SideLink
                  icon={Home}
                  label={t('dashboard.nav.summary')}
                  to={`/business/${businessId ?? ''}`}
                />
                <SideLink
                  icon={CalendarDays}
                  label={t('dashboard.nav.appointments')}
                  to={`/business/${businessId ?? ''}/appointments`}
                />
                <SideLink
                  icon={UsersRound}
                  label={t('dashboard.nav.team')}
                  to={`/business/${businessId ?? ''}/team`}
                />
                <SideLink
                  icon={UsersRound}
                  label={t('dashboard.nav.customers')}
                  to={`/business/${businessId ?? ''}/customers`}
                />
                <SideLink
                  icon={Settings}
                  label={t('dashboard.nav.catalog')}
                  to={`/business/${businessId ?? ''}/catalog`}
                />
                <SideLink
                  icon={Settings}
                  label={t('dashboard.nav.settings')}
                  to={`/business/${businessId ?? ''}/settings`}
                />
                <SideLink
                  icon={Clock3}
                  label={t('dashboard.nav.operations')}
                  to={`/business/${businessId ?? ''}/operations`}
                />
                <SideLink
                  icon={Megaphone}
                  label={t('growth.nav')}
                  to={`/business/${businessId ?? ''}/growth`}
                />
              </nav>
            </aside>
          </div>
        )}
      </div>
    </div>
  )
}

function SideLink({
  icon: Icon,
  label,
  to,
  active = false
}: {
  icon: typeof Home
  label: string
  to?: string
  active?: boolean
}) {
  const className = `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold ${active ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'text-slate-600 dark:text-slate-300'}`

  if (to) {
    return (
      <Link to={to} className={className}>
        <Icon className="size-5" />
        {label}
      </Link>
    )
  }

  return (
    <span className={className}>
      <Icon className="size-5" />
      {label}
    </span>
  )
}
function MobileLink({ icon: Icon, label, to }: { icon: typeof Home; label: string; to: string }) {
  return (
    <Link
      to={to}
      className="flex flex-col items-center gap-1 py-1 text-[11px] font-bold text-slate-500"
    >
      <Icon className="size-5" />
      {label}
    </Link>
  )
}
function DashboardMetric({
  label,
  value,
  detail,
  tone
}: {
  label: string
  value: string
  detail: string
  tone: 'indigo' | 'amber' | 'emerald' | 'violet'
}) {
  return (
    <article className="panel !p-5">
      <span className={`metric-dot metric-${tone}`} />
      <p className="mt-5 text-sm font-bold text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-black tracking-tight">{value}</p>
      <p className="mt-2 text-xs text-slate-500">{detail}</p>
    </article>
  )
}
