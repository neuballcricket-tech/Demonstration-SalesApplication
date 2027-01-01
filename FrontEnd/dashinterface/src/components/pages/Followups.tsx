import { usePagination } from '../../hooks/usePagination'
import Pagination from '../shared/Pagination'
import { useMemo, useState, type ReactNode } from 'react'
import { ClipboardList, CheckCircle2, AlertTriangle, ListPlus, History, Phone, Zap, Lock } from 'lucide-react'
import {
  EMPLOYEES, isOverdue, daysOverdue, todayISO, isSpotInquiry,
  type Inquiry, type Task, type MissingItem, type Followup,
} from '../../types'
import { useRole } from '../../RoleContext'
import { Badge, Button, Checkbox, ComboBox, DatePicker, EmptyState, Input, Select, Tooltip, type Option } from '../ui'
import { cn } from '../../lib/cn'

const EMPLOYEE_OPTIONS: Option[] = EMPLOYEES.map(e => ({ value: String(e.id), label: e.name }))

const CARD = 'rounded-card border border-line-soft bg-surface p-4'
const SECTION_TITLE = 'm-0 text-label font-bold tracking-label text-fg-label uppercase'
const SECTION_HINT = 'text-label text-fg-muted'
const TH = 'border-0 border-b border-line px-2 py-2 text-left align-bottom text-label font-semibold tracking-label text-fg-label uppercase'
const TD = 'px-2 py-3 align-middle'
const ROW = 'border-0 border-b border-line-soft'

/** Chase count colour: 5+ danger, 2+ warning, otherwise success (text for the count, background for the bar). */
const chaseTone = (chases: number) =>
  chases >= 5 ? { text: 'text-danger', bar: 'bg-danger' } : chases >= 2 ? { text: 'text-warning', bar: 'bg-warning' } : { text: 'text-success', bar: 'bg-success' }

/** Card heading: optional icon, title and one-line hint, with an optional badge on the right. */
function SectionHeader({ icon, title, hint, badge }: { icon?: ReactNode; title: string; hint: ReactNode; badge?: ReactNode }) {
  return (
    <div className="mb-3.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        {icon}
        <div>
          <h3 className={cn(SECTION_TITLE, 'mb-1')}>{title}</h3>
          <div className={SECTION_HINT}>{hint}</div>
        </div>
      </div>
      {badge}
    </div>
  )
}

/** A disabled button cannot be hovered or focused, so it keeps a native title instead of the Tooltip. */
function CompleteTaskButton({ allowed, onClick }: { allowed: boolean; onClick: () => void }) {
  const label = allowed ? 'Complete task' : 'Restricted - requires CS, Sales, or Procurement role'
  const button = (
    <Button size="sm" className="w-7 px-0" icon={<CheckCircle2 size={14} aria-hidden="true" />} aria-label={label} title={allowed ? undefined : label} disabled={!allowed} onClick={onClick} />
  )
  return allowed ? <Tooltip content={label}>{button}</Tooltip> : button
}

interface FollowupsProps {
  inquiries: Inquiry[]
  tasks: Task[]
  missingItems: MissingItem[]
  followups: Followup[]
  onAddFollowup: (customerName: string, note: string, completionFlag: boolean, employeeId?: number) => void
  onAddTask: (customerName: string, taskText: string, dueDate: string, employeeId: number) => void
  onCompleteTask: (id: string) => void
}

export default function Followups({
  inquiries, tasks, missingItems, followups,
  onAddFollowup, onAddTask, onCompleteTask,
}: FollowupsProps) {
  const { hasPermission } = useRole()
  const canCreateFollowup = hasPermission('followup:create')
  const canCreateTask = hasPermission('task:create')
  const canCompleteTask = hasPermission('task:complete')
  const [followupCustomer, setFollowupCustomer] = useState('')
  const [followupNote, setFollowupNote] = useState('')
  const [followupEmployee, setFollowupEmployee] = useState<number>(1)
  const [completionFlag, setCompletionFlag] = useState<boolean>(true)

  const [taskCustomer, setTaskCustomer] = useState('')
  const [taskText, setTaskText] = useState('')
  const [taskDue, setTaskDue] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    return d.toISOString().slice(0, 10)
  })
  const [taskEmployee, setTaskEmployee] = useState<number>(1)

  const empName = (id: number) => EMPLOYEES.find(e => e.id === id)?.name ?? `EMP-${id}`
  const customerOptions = Array.from(new Set(inquiries.map(i => i.customer_name)))
  const customerItems = customerOptions.filter(Boolean).map(value => ({ value }))

  const handleLogFollowup = () => {
    if (!followupCustomer.trim()) return
    onAddFollowup(followupCustomer.trim(), followupNote.trim(), completionFlag, followupEmployee)
    setFollowupCustomer('')
    setFollowupNote('')
  }

  const handleAddTask = () => {
    if (!taskCustomer.trim() || !taskText.trim()) return
    onAddTask(taskCustomer.trim(), taskText.trim(), taskDue, taskEmployee)
    setTaskCustomer('')
    setTaskText('')
  }

  const followupPagination = usePagination(followups)
  const taskPagination = usePagination(tasks)
  const missingPagination = usePagination(missingItems)

  const today = todayISO()

  // ---- Phase 4.1: Most-chased pending inquiries (the "15× chasing procurement" pain point) ----
  const mostChased = useMemo(() => {
    const counts = new Map<string, number>()
    for (const f of followups) {
      if (!f.inquiry_id) continue
      counts.set(f.inquiry_id, (counts.get(f.inquiry_id) ?? 0) + 1)
    }
    return inquiries
      .filter(i => i.status === 'pending')
      .map(i => ({ inquiry: i, chases: counts.get(i.id) ?? 0 }))
      .sort((a, b) => b.chases - a.chases)
      .slice(0, 5)
  }, [inquiries, followups])

  // ---- Phase 4.2: Spot-rate / urgent inquiries (15-min windows per the Friday meeting) ----
  const spotInquiries = useMemo(
    () => inquiries.filter(i => i.status === 'pending' && isSpotInquiry(i.inquiry_text ?? '')),
    [inquiries],
  )

  return (
    <div className="mx-auto max-w-[1200px] p-6">
      <div className="mb-4 flex items-center gap-2">
        <ClipboardList size={18} aria-hidden="true" className="text-primary" />
        <h2 className="m-0 text-title font-bold text-fg">Operations</h2>
        <span className="ml-2 text-label text-fg-muted">
          Follow-ups, tasks, urgent spot rates, and most-chased inquiries
        </span>
      </div>

      {/* Phase 4.2: Spot Rate / Urgent - only render if we actually have any */}
      {spotInquiries.length > 0 && (
        <div className={cn(CARD, 'mb-4 border-danger-line')}>
          <SectionHeader
            icon={<Zap size={15} aria-hidden="true" className="text-danger" />}
            title="Spot Rate / Urgent - Time Critical"
            hint="Confirm within 15 minutes · spot-rate validity windows are short"
            badge={<Badge tone="danger">{spotInquiries.length} urgent</Badge>}
          />
          <div className="flex flex-col gap-2">
            {spotInquiries.map(i => (
              <div key={i.id} className="flex items-center justify-between gap-3 rounded-card border border-danger-line bg-danger-bg px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="text-control font-bold text-fg">{i.customer_name}</span>
                    <span className="font-mono text-label text-fg-muted">{i.id}</span>
                    <Badge tone="danger">SPOT · 15-min window</Badge>
                  </div>
                  <div className="truncate text-label text-fg-label">
                    {i.origin} → {i.destination} · {i.request} · via {i.channel}
                  </div>
                </div>
                <span className="text-label whitespace-nowrap text-fg-muted">
                  {empName(i.employee_id)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Phase 4.1: Most-chased inquiries - surfaces the procurement chase load */}
      {mostChased.length > 0 && (
        <div className={cn(CARD, 'mb-4')}>
          <SectionHeader
            icon={<Phone size={14} aria-hidden="true" className="text-warning" />}
            title="Most-Chased Pending Inquiries"
            hint="How many times sales has followed up - high counts = procurement bottleneck"
          />
          <div className="flex flex-col gap-2">
            {mostChased.map(({ inquiry: i, chases }) => {
              const intensity = Math.min(1, chases / 10)
              const tone = chaseTone(chases)
              return (
                <div key={i.id} className="rounded-card border border-line-soft bg-surface px-3 py-2.5">
                  <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="text-control font-bold text-fg">{i.customer_name}</span>
                      <span className="font-mono text-label text-fg-muted">{i.id}</span>
                      <span className="truncate text-label text-fg-muted">
                        {i.origin} → {i.destination}
                      </span>
                    </div>
                    <span className={cn('text-control font-extrabold whitespace-nowrap', tone.text)}>
                      {chases} {chases === 1 ? 'chase' : 'chases'}
                    </span>
                  </div>
                  <div className="h-1 overflow-hidden rounded-full bg-canvas">
                    <div className={cn('h-full transition-[width] duration-300', tone.bar)} style={{ width: `${intensity * 100}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Section 1: Add Follow-up */}
      <div className={cn(CARD, 'mb-4')}>
        <h3 className={cn(SECTION_TITLE, 'mb-1.5')}>Log Follow-up</h3>
        <div className={cn(SECTION_HINT, 'mb-3.5')}>Every entry creates a row in fact_followups · check "complete" to also close the inquiry</div>

        <div className="mb-3 grid grid-cols-[1fr_1.6fr_1fr_auto] items-start gap-3">
          <ComboBox
            aria-label="Follow-up customer"
            value={followupCustomer}
            onChange={setFollowupCustomer}
            items={customerItems}
            placeholder="Select / type customer"
          />
          <Input
            aria-label="Follow-up note"
            value={followupNote}
            onChange={e => setFollowupNote(e.target.value)}
            placeholder='Note (e.g. "Called, awaiting SI")'
          />
          <Select
            aria-label="Follow-up employee"
            value={String(followupEmployee)}
            onChange={v => setFollowupEmployee(Number(v))}
            options={EMPLOYEE_OPTIONS}
          />
          <Button
            variant="primary"
            onClick={() => canCreateFollowup && handleLogFollowup()}
            disabled={!canCreateFollowup}
            title={canCreateFollowup ? 'Log follow-up' : 'Restricted - requires CS, Sales, or Procurement role'}
            icon={canCreateFollowup ? <CheckCircle2 size={14} aria-hidden="true" /> : <Lock size={12} aria-hidden="true" />}
          >
            Log Follow-up
          </Button>
        </div>

        <Checkbox checked={completionFlag} onChange={setCompletionFlag}>
          Mark inquiry as Completed
        </Checkbox>
      </div>

      {/* Section 1b: Recent follow-ups history */}
      <div className={cn(CARD, 'mb-4')}>
        <SectionHeader
          icon={<History size={14} aria-hidden="true" className="text-primary" />}
          title="Recent Follow-ups"
          hint={<>{followups.length} records · most recent first</>}
        />

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-control">
            <thead>
              <tr>
                <th className={TH}>When</th>
                <th className={TH}>Customer</th>
                <th className={TH}>Note</th>
                <th className={TH}>Employee</th>
                <th className={TH}>Closed inquiry?</th>
              </tr>
            </thead>
            <tbody>
              {followupPagination.pageItems.map(f => (
                <tr key={f.id} className={ROW}>
                  <td className={cn(TD, 'whitespace-nowrap text-fg-muted')}>{f.created_at}</td>
                  <td className={cn(TD, 'font-semibold text-fg')}>{f.customer_name}</td>
                  <td className={cn(TD, 'text-fg-label')}>{f.note}</td>
                  <td className={cn(TD, 'text-fg-label')}>{empName(f.employee_id)}</td>
                  <td className={TD}>
                    <Badge tone={f.completion_flag ? 'success' : 'warning'}>
                      {f.completion_flag ? 'Yes' : 'No'}
                    </Badge>
                  </td>
                </tr>
              ))}
              {followups.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-0">
                    <EmptyState title="No follow-ups logged yet." />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination pagination={followupPagination} label="Follow-ups" />
      </div>

      {/* Section 2: Tasks */}
      <div className={cn(CARD, 'mb-4')}>
        <h3 className={cn(SECTION_TITLE, 'mb-1.5')}>Tasks</h3>
        <div className={cn(SECTION_HINT, 'mb-3.5')}>
          {tasks.filter(t => t.status === 'pending').length} pending · {tasks.filter(t => t.status === 'pending' && isOverdue(t.due_date)).length} overdue · {tasks.filter(t => t.status === 'completed').length} completed
        </div>

        <div className="mb-3.5 grid grid-cols-[1fr_1.4fr_160px_1fr_auto] items-start gap-3">
          <ComboBox
            aria-label="Task customer"
            value={taskCustomer}
            onChange={setTaskCustomer}
            items={customerItems}
            placeholder="Customer"
          />
          <Input
            aria-label="Task"
            value={taskText}
            onChange={e => setTaskText(e.target.value)}
            placeholder="Task (e.g. Send Quotation)"
          />
          <DatePicker aria-label="Task due date" value={taskDue} onChange={setTaskDue} />
          <Select
            aria-label="Task employee"
            value={String(taskEmployee)}
            onChange={v => setTaskEmployee(Number(v))}
            options={EMPLOYEE_OPTIONS}
          />
          <Button
            variant="primary"
            onClick={() => canCreateTask && handleAddTask()}
            disabled={!canCreateTask || !taskCustomer.trim() || !taskText.trim()}
            title={canCreateTask ? 'Add task' : 'Restricted - requires CS, Sales, or Procurement role'}
            icon={canCreateTask ? <ListPlus size={14} aria-hidden="true" /> : <Lock size={12} aria-hidden="true" />}
          >
            Add Task
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-control">
            <thead>
              <tr>
                <th className={TH}>Customer</th>
                <th className={TH}>Task</th>
                <th className={TH}>Status</th>
                <th className={TH}>Due Date</th>
                <th className={TH}>Employee</th>
                <th className={TH}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {taskPagination.pageItems.map(t => {
                const isPending = t.status === 'pending'
                const overdue = isPending && isOverdue(t.due_date)
                const dueToday = isPending && t.due_date === today
                return (
                  <tr key={t.id} className={ROW}>
                    <td className={cn(TD, 'font-semibold text-fg')}>{t.customer_name}</td>
                    <td className={cn(TD, 'text-fg-label')}>{t.task}</td>
                    <td className={TD}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={isPending ? 'warning' : 'success'}>
                          {isPending ? 'Pending' : 'Completed'}
                        </Badge>
                        {overdue && <Badge tone="danger">{daysOverdue(t.due_date)}d overdue</Badge>}
                        {dueToday && <Badge tone="info">Due today</Badge>}
                      </div>
                    </td>
                    <td className={cn(TD, overdue ? 'font-semibold text-danger' : 'text-fg-muted')}>{t.due_date}</td>
                    <td className={cn(TD, 'text-fg-label')}>{empName(t.employee_id)}</td>
                    <td className={TD}>
                      {isPending && (
                        <CompleteTaskButton allowed={canCompleteTask} onClick={() => canCompleteTask && onCompleteTask(t.id)} />
                      )}
                    </td>
                  </tr>
                )
              })}
              {tasks.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-0">
                    <EmptyState title="No tasks yet." />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination pagination={taskPagination} label="Tasks" />
      </div>

      {/* Section 3: Missing Tasks */}
      <div className={cn(CARD, 'border-warning-line')}>
        <SectionHeader
          icon={<AlertTriangle size={16} aria-hidden="true" className="text-warning" />}
          title="Missing Tasks"
          hint="Customers with outstanding documents or actions blocking the deal · cutoff dates flagged"
          badge={<Badge tone="warning">{missingItems.length} items</Badge>}
        />

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-control">
            <thead>
              <tr>
                <th className={TH}>Customer</th>
                <th className={TH}>Missing Item</th>
                <th className={TH}>Outstanding Since</th>
                <th className={TH}>Cutoff</th>
                <th className={TH}>Owner</th>
              </tr>
            </thead>
            <tbody>
              {missingPagination.pageItems.map(m => {
                const overdue = isOverdue(m.cutoff_date)
                const dueToday = m.cutoff_date === today
                return (
                  <tr key={m.id} className={ROW}>
                    <td className={cn(TD, 'font-semibold text-fg')}>{m.customer_name}</td>
                    <td className={cn(TD, 'font-semibold text-warning')}>
                      <span className="inline-flex items-center gap-1.5">
                        <AlertTriangle size={12} aria-hidden="true" /> {m.missing_item}
                      </span>
                    </td>
                    <td className={cn(TD, 'text-fg-muted')}>{m.since}</td>
                    <td className={TD}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={overdue ? 'font-semibold text-danger' : 'text-fg-muted'}>
                          {m.cutoff_date ?? '-'}
                        </span>
                        {overdue && <Badge tone="danger">{daysOverdue(m.cutoff_date)}d past</Badge>}
                        {dueToday && <Badge tone="info">Cutoff today</Badge>}
                      </div>
                    </td>
                    <td className={cn(TD, 'text-fg-label')}>{empName(m.employee_id)}</td>
                  </tr>
                )
              })}
              {missingItems.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-0">
                    <EmptyState title="Nothing missing - all customers up to date." />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination pagination={missingPagination} label="Missing items" />
      </div>
    </div>
  )
}
