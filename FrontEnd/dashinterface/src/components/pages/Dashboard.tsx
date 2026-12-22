import { useMemo, type ReactNode } from 'react'
import { Clock, CheckCircle2, Users as UsersIcon, AlertTriangle, ArrowRight, ShieldCheck, Target, Building2, LayoutDashboard } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, type TooltipContentProps } from 'recharts'
import KPICard from '../shared/KPICard'
import NLQBox from '../shared/NLQBox'
import { EMPLOYEES, SBUS, isOverdue, type Inquiry, type Task, type Followup, type MissingItem, type KPIItem, type PageId, type SBU, type Quote } from '../../types'
import { Badge, Button } from '../ui'
import { CHART_SERIES, COLOR } from '../ui/tokens'
import { cn } from '../../lib/cn'

interface DashboardProps {
  inquiries: Inquiry[]
  tasks: Task[]
  followups: Followup[]
  missingItems: MissingItem[]
  quotes: Quote[]
  onGoTo: (page: PageId) => void
  /** Whether the user may open a page: a button leading where they may not go is left out */
  canGoTo: (page: PageId) => boolean
}

const CARD = 'rounded-card border border-line-soft bg-surface p-4'
const BAR_TRACK = 'h-1.5 overflow-hidden rounded-full bg-disabled'
const LEGEND_DOT = 'size-2 shrink-0 rounded-option'
const TH = 'border-0 border-b border-line px-2 py-2.5 text-left align-bottom text-label font-semibold tracking-label text-fg-label uppercase'
const TD = 'px-2 py-3 align-middle'

type TipProps = Partial<Pick<TooltipContentProps<number, string>, 'active' | 'payload' | 'label'>>

const Tip = ({ active, payload, label }: TipProps) => {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-card border border-line-popover bg-surface px-3.5 py-2.5 shadow-popover">
      <div className="mb-1.5 text-label text-fg-muted">{label}</div>
      {payload.map((p, i) => (
        <div key={i} className="mb-0.5 text-control font-semibold" style={{ color: p.color || COLOR.text }}>
          {p.name}: {p.value}
        </div>
      ))}
    </div>
  )
}

function CardHead({ title, sub, icon }: { title: string; sub: string; icon?: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      {icon}
      <div>
        <div className="text-label font-bold tracking-label text-fg-label uppercase">{title}</div>
        <div className="mt-1 text-label text-fg-muted">{sub}</div>
      </div>
    </div>
  )
}

// Chart colours: pending is amber, completed is green
const PENDING_COLOR = COLOR.warning
const COMPLETED_COLOR = COLOR.success
const AXIS_TICK = { fill: COLOR.muted, fontSize: 11 }

// SBU label colours (used by both the SBU card and the per-SBU list).
const SBU_COLORS: Record<SBU, string> = {
  'Ocean Exports': COLOR.primary,
  'Ocean Imports': COLOR.success,
  'Air Freight': COLOR.warning,
  'Domestic': CHART_SERIES[2],
}

// Hit-rate band colours so 70%+ reads green, 40–69% amber, below red.
const rateColor = (rate: number) =>
  rate >= 70 ? COLOR.success : rate >= 40 ? COLOR.warning : COLOR.danger

export default function Dashboard({ inquiries, tasks, followups, missingItems, quotes, onGoTo, canGoTo }: DashboardProps) {
  const today = new Date().toISOString().slice(0, 10)
  const pending = inquiries.filter(i => i.status === 'pending').length
  const completedToday = inquiries.filter(
    i => i.status === 'completed' && i.completed_at?.startsWith(today),
  ).length
  const activeCustomers = new Set(
    inquiries.filter(i => i.status === 'pending').map(i => i.customer_name),
  ).size
  const overdueCount =
    tasks.filter(t => t.status === 'pending' && isOverdue(t.due_date)).length +
    missingItems.filter(m => isOverdue(m.cutoff_date)).length

  // Phase 5: real count of quotes awaiting SBU-head approval (margin under floor).
  const pendingApprovals = quotes.filter(q => q.status === 'Awaiting Approval').length
  const confirmedQuotes = quotes.filter(q => q.status === 'Confirmed').length

  const kpis: KPIItem[] = [
    { label: 'Pending Inquiries', value: String(pending), change: 'awaiting action', trend: 'neutral', color: 'warning' },
    { label: 'Completed Today',  value: String(completedToday), change: 'closed today', trend: 'up', color: 'success' },
    { label: 'Active Customers', value: String(activeCustomers), change: 'with open requests', trend: 'neutral', color: 'accent' },
    { label: 'Overdue Items',    value: String(overdueCount), change: 'past due / cutoff', trend: overdueCount > 0 ? 'down' : 'neutral', color: 'danger' },
    { label: 'Pending Approvals', value: String(pendingApprovals), change: 'margin reviews', trend: pendingApprovals > 0 ? 'down' : 'neutral', color: 'purple', sub: `${confirmedQuotes} confirmed quotes` },
  ]

  const kpiIcons = [Clock, CheckCircle2, UsersIcon, AlertTriangle, ShieldCheck]

  const total = inquiries.length
  const completedTotal = inquiries.filter(i => i.status === 'completed').length
  const completionRate = total === 0 ? 0 : Math.round((completedTotal / total) * 100)

  // ---- Salesperson hit-rate (3.1) ----
  const hitRates = useMemo(() => {
    return EMPLOYEES.map(emp => {
      const owned = inquiries.filter(i => i.employee_id === emp.id)
      const completed = owned.filter(i => i.status === 'completed').length
      const totalOwned = owned.length
      const rate = totalOwned === 0 ? 0 : Math.round((completed / totalOwned) * 100)
      return { id: emp.id, name: emp.name, role: emp.role, total: totalOwned, completed, rate }
    }).sort((a, b) => b.rate - a.rate)
  }, [inquiries])

  // ---- SBU breakdown (3.2) ----
  const sbuStats = useMemo(() => {
    return SBUS.map(sbu => {
      const owned = inquiries.filter(i => i.sbu === sbu)
      return {
        sbu,
        total: owned.length,
        pending: owned.filter(i => i.status === 'pending').length,
        completed: owned.filter(i => i.status === 'completed').length,
      }
    }).sort((a, b) => b.total - a.total)
  }, [inquiries])
  const maxSbuTotal = Math.max(1, ...sbuStats.map(s => s.total))

  // ---- Existing charts ----
  const byDay = useMemo(() => {
    const map = new Map<string, { day: string; pending: number; completed: number }>()
    for (const inq of inquiries) {
      const day = inq.created_at.slice(0, 10)
      const row = map.get(day) ?? { day, pending: 0, completed: 0 }
      if (inq.status === 'pending') row.pending += 1
      else row.completed += 1
      map.set(day, row)
    }
    return Array.from(map.values()).sort((a, b) => (a.day < b.day ? -1 : 1))
  }, [inquiries])

  const byChannel = useMemo(() => {
    const map = new Map<string, number>()
    for (const inq of inquiries) {
      map.set(inq.channel ?? 'Unknown', (map.get(inq.channel ?? 'Unknown') ?? 0) + 1)
    }
    const colors: Record<string, string> = { WhatsApp: COLOR.success, Email: CHART_SERIES[0], Phone: COLOR.warning }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value, color: colors[name] ?? CHART_SERIES[2] }))
  }, [inquiries])

  const recent = inquiries.slice(0, 5)
  const empName = (id: number) => EMPLOYEES.find(e => e.id === id)?.name ?? `EMP-${id}`

  const lifetimeTiles = [
    { label: 'Total Inquiries', value: total, color: 'text-primary' },
    { label: 'Completed', value: completedTotal, color: 'text-success' },
    { label: 'Completion Rate', value: `${completionRate}%`, color: 'text-warning' },
  ]

  return (
    <div className="mx-auto max-w-[1200px] p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <LayoutDashboard size={18} aria-hidden="true" className="text-primary" />
          <h2 className="m-0 text-title font-bold text-fg">Dashboard</h2>
          <span className="ml-2 text-label text-fg-muted">
            Operations snapshot, lifetime activity, and salesperson performance
          </span>
        </div>
        {canGoTo('chat') && (
          <Button variant="primary" onClick={() => onGoTo('chat')}>
            New Inquiry <ArrowRight size={12} aria-hidden="true" />
          </Button>
        )}
      </div>

      {/* Top KPI cards - operational right-now snapshot, plus approval queue placeholder */}
      <div className="mb-4 grid grid-cols-2 gap-4 min-[961px]:grid-cols-3 min-[1281px]:grid-cols-5">
        {kpis.map((k, i) => {
          const Icon = kpiIcons[i]
          return (
            <div key={k.label} className="relative">
              <KPICard {...k} />
              <div aria-hidden="true" className="absolute top-3 right-3 flex text-fg-muted opacity-50">
                <Icon size={14} />
              </div>
            </div>
          )
        })}
      </div>

      {/* Lifetime summary tiles */}
      <div className="mb-4 grid grid-cols-3 gap-4">
        {lifetimeTiles.map(t => (
          <div key={t.label} className={CARD}>
            <div className="mb-2 text-label tracking-label text-fg-muted uppercase">{t.label}</div>
            <div className={cn('text-2xl font-extrabold', t.color)}>{t.value}</div>
          </div>
        ))}
      </div>

      {/* NLQ box */}
      <NLQBox inquiries={inquiries} tasks={tasks} missingItems={missingItems} followups={followups} />

      {/* Performance row - hit rate + SBU breakdown */}
      <div className="mb-4 grid grid-cols-2 gap-4">
        <div className={CARD}>
          <CardHead
            title="Salesperson Hit Rate"
            sub="Inquiry → completion conversion"
            icon={<Target size={14} aria-hidden="true" className="shrink-0 text-primary" />}
          />
          <div className="mt-4 flex flex-col gap-3">
            {hitRates.map(r => (
              <div key={r.id}>
                <div className="mb-1 flex items-baseline justify-between gap-2">
                  <div>
                    <span className="text-control font-semibold text-fg">{r.name}</span>
                    <span className="ml-2 text-label text-fg-muted">{r.role}</span>
                  </div>
                  <span className="text-label whitespace-nowrap text-fg-muted">
                    {r.completed}/{r.total} ·{' '}
                    <strong className="text-control" style={{ color: rateColor(r.rate) }}>{r.rate}%</strong>
                  </span>
                </div>
                <div className={BAR_TRACK}>
                  <div
                    className="h-full rounded-full transition-[width] duration-300"
                    style={{ width: `${r.rate}%`, background: rateColor(r.rate) }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className={CARD}>
          <CardHead
            title="SBU Breakdown"
            sub="Inquiries per Strategic Business Unit"
            icon={<Building2 size={14} aria-hidden="true" className="shrink-0 text-primary" />}
          />
          <div className="mt-4 flex flex-col gap-3">
            {sbuStats.map(s => {
              const widthPct = (s.total / maxSbuTotal) * 100
              const pendingPct = s.total === 0 ? 0 : (s.pending / s.total) * 100
              return (
                <div key={s.sbu}>
                  <div className="mb-1 flex items-baseline justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-control font-semibold text-fg">
                      <span className={LEGEND_DOT} style={{ background: SBU_COLORS[s.sbu] }} />
                      {s.sbu}
                    </span>
                    <span className="text-label text-fg-muted">
                      {s.total > 0 ? (
                        <>
                          {s.pending} pending · {s.completed} completed · <strong className="text-fg">{s.total} total</strong>
                        </>
                      ) : (
                        <span className="italic">no activity</span>
                      )}
                    </span>
                  </div>
                  <div className={BAR_TRACK}>
                    <div
                      className="h-full overflow-hidden rounded-full"
                      style={{ width: `${widthPct}%`, background: SBU_COLORS[s.sbu] }}
                    >
                      {/* Pending portion appears slightly faded to distinguish from completed */}
                      <div className="h-full bg-black/20" style={{ width: `${pendingPct}%` }} />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
          <div className="mt-4 flex gap-3 text-label text-fg-muted">
            <span className="flex items-center gap-1">
              <span className={cn(LEGEND_DOT, 'border border-line-soft bg-black/20')} />
              Pending portion
            </span>
            <span className="flex items-center gap-1">
              <span className={cn(LEGEND_DOT, 'bg-primary')} />
              Completed portion
            </span>
          </div>
        </div>
      </div>

      {/* Charts - pending vs completed per day, plus channel mix */}
      <div className="mb-4 grid grid-cols-[1.6fr_1fr] gap-4">
        <div className={CARD}>
          <div className="mb-4">
            <CardHead title="Inquiries per day" sub="Pending vs completed" />
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={byDay} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={COLOR.border} strokeOpacity={0.5} vertical={false} />
              <XAxis dataKey="day" tick={AXIS_TICK} axisLine={false} tickLine={false} />
              <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip content={<Tip />} />
              <Bar dataKey="pending" name="Pending" fill={PENDING_COLOR} radius={[3, 3, 0, 0]} opacity={0.85} />
              <Bar dataKey="completed" name="Completed" fill={COMPLETED_COLOR} radius={[3, 3, 0, 0]} opacity={0.85} />
            </BarChart>
          </ResponsiveContainer>
          <div className="mt-2 flex gap-3">
            {[[PENDING_COLOR, 'Pending'], [COMPLETED_COLOR, 'Completed']].map(([c, l]) => (
              <div key={l} className="flex items-center gap-1.5">
                <div className={LEGEND_DOT} style={{ background: c }} />
                <span className="text-label text-fg-muted">{l}</span>
              </div>
            ))}
          </div>
        </div>

        <div className={CARD}>
          <div className="mb-4">
            <CardHead title="By Channel" sub="Where inquiries come from" />
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie data={byChannel} dataKey="value" innerRadius={50} outerRadius={86} paddingAngle={4} startAngle={90} endAngle={450}>
                {byChannel.map((e, i) => <Cell key={i} fill={e.color} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-2 flex flex-col gap-1.5">
            {byChannel.map(c => (
              <div key={c.name} className="flex items-center justify-between text-control">
                <div className="flex items-center gap-2">
                  <div className={LEGEND_DOT} style={{ background: c.color }} />
                  <span className="text-fg-label">{c.name}</span>
                </div>
                <span className="font-bold text-fg">{c.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      <div className={CARD}>
        <div className="mb-3 flex items-center justify-between">
          <CardHead title="Recent Activity" sub="Latest 5 customer inquiries" />
          {canGoTo('inquiry-list') && (
            <Button onClick={() => onGoTo('inquiry-list')}>
              View all
            </Button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-control">
            <thead>
              <tr>
                <th className={TH}>Customer</th>
                <th className={TH}>Inquiry</th>
                <th className={TH}>Status</th>
                <th className={TH}>Employee</th>
                <th className={TH}>Time</th>
              </tr>
            </thead>
            <tbody>
              {recent.map(i => {
                const isPending = i.status === 'pending'
                return (
                  <tr key={i.id} className="border-0 border-b border-line-soft">
                    <td className={cn(TD, 'font-semibold text-fg')}>
                      {i.customer_name}
                      <div className="mt-0.5 text-label font-normal text-fg-muted">
                        {i.id} · {i.channel}
                      </div>
                    </td>
                    <td className={cn(TD, 'max-w-80 text-fg-label')}>
                      <div className="truncate" title={i.inquiry_text}>
                        {i.inquiry_text}
                      </div>
                    </td>
                    <td className={TD}>
                      <Badge tone={isPending ? 'warning' : 'success'}>{isPending ? 'Pending' : 'Completed'}</Badge>
                    </td>
                    <td className={cn(TD, 'whitespace-nowrap text-fg-label')}>{empName(i.employee_id)}</td>
                    <td className={cn(TD, 'text-fg-muted')}>{i.created_at}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
