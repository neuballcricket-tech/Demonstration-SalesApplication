import { CheckSquare } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components'
import {
  apiApprovalInbox, apiDecideApproval, apiMyApprovals, announceApprovalsChanged, type ApprovalRow, type ApprovalStatus,
} from '../../api'
import { DECIDE_QUOTES, allows } from '../../lib/access'
import { cn } from '../../lib/cn'
import { formatMoney } from '../../lib/money'
import { useRole } from '../../RoleContext'
import { Badge, Button, EmptyState, ErrorState, Field, LoadingState, Modal, Textarea } from '../ui'

const CARD = 'rounded-card border border-line-soft bg-surface'
const TH = 'border-0 border-b border-line px-3 py-2.5 text-left align-bottom text-label font-semibold tracking-label text-fg-label uppercase'
const TD = 'border-t border-line-soft px-3 py-2.5 align-middle'

const pct = (value: string | null | undefined) =>
  value == null ? '-' : `${Number(value).toLocaleString('en', { maximumFractionDigits: 2 })}%`
const time = (iso: string | null) => iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''
const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Please try again.')

const quoteRef = (r: ApprovalRow) => `Q-${r.snapshot.quote_id ?? r.subject_id}`
const routeOf = (r: ApprovalRow) => {
  const { inq_id, origin, destination } = r.snapshot
  const lane = origin || destination ? `${origin ?? '?'} → ${destination ?? '?'}` : ''
  return [inq_id ? `INQ-${inq_id}` : '', lane].filter(Boolean).join(' · ')
}
const isLow = (r: ApprovalRow) => r.kind === 'quote_low_margin'
/** Quote margin requests: this page shows only these (a KYC completion is recorded as an approval too, but nobody asked for it). */
const isQuoteRequest = (r: ApprovalRow) => r.kind.startsWith('quote_')
const NEEDS: Record<string, string> = { quote_low_margin: 'Sales Head', quote_below_margin: 'Sales Manager' }

const STATUS: Record<ApprovalStatus, { label: string; tone: 'warning' | 'success' | 'danger' | 'neutral' }> = {
  pending: { label: 'Waiting', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Not approved', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}

/** The lowest margin, red for the Sales Head's band, amber for a Sales Manager's, with the target beside it. */
function Margin({ row }: { row: ApprovalRow }) {
  const { lowest_margin_pct, target_pct } = row.snapshot
  return (
    <span className="whitespace-nowrap">
      <span className={cn('font-semibold', isLow(row) ? 'text-danger' : 'text-warning-fg')}>{pct(lowest_margin_pct)}</span>
      {!isLow(row) && target_pct != null && <span className="ml-1 text-label text-fg-muted">/ {pct(target_pct)}</span>}
    </span>
  )
}

/** Margin approvals (RBAC Phase 6): what waits for my decision, and the approvals I asked for. */
export default function Approvals({ onFlash }: { onFlash: (message: string) => void }) {
  const { features } = useRole()
  const decides = allows(features, DECIDE_QUOTES)
  const asks = allows(features, 'quotation.send:E')
  const [inbox, setInbox] = useState<ApprovalRow[] | null>(null)
  const [mine, setMine] = useState<ApprovalRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deciding, setDeciding] = useState<{ row: ApprovalRow; decision: 'approve' | 'reject' } | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [toDecide, asked] = await Promise.all([decides ? apiApprovalInbox() : [], asks ? apiMyApprovals() : []])
      setInbox(toDecide.filter(isQuoteRequest))
      setMine(asked.filter(isQuoteRequest))
    } catch (err) {
      setError(errorText(err))
    }
  }, [decides, asks])

  useEffect(() => {
    let live = true
    Promise.all([decides ? apiApprovalInbox() : [], asks ? apiMyApprovals() : []]).then(
      ([toDecide, asked]) => { if (live) { setInbox(toDecide.filter(isQuoteRequest)); setMine(asked.filter(isQuoteRequest)) } },
      err => { if (live) setError(errorText(err)) },
    )
    return () => { live = false }
  }, [decides, asks])

  const decided = (decision: 'approve' | 'reject') => {
    setDeciding(null)
    onFlash(decision === 'approve' ? 'Approved' : 'Not approved')
    announceApprovalsChanged()
    void load()
  }

  const body = (rows: ApprovalRow[] | null, table: (rows: ApprovalRow[]) => React.ReactNode, empty: string) => {
    if (error) return <ErrorState message={error} onRetry={() => void load()} />
    if (rows === null) return <LoadingState label="Loading approvals…" />
    if (rows.length === 0) return <EmptyState title={empty} />
    return <div className="overflow-x-auto">{table(rows)}</div>
  }

  const inboxTable = (rows: ApprovalRow[]) => (
    <table className="w-full border-collapse text-control">
      <thead>
        <tr>
          {['Quote', 'Customer', 'Asked by', 'Lowest margin', 'Needs', 'Asked'].map(h => <th key={h} scope="col" className={TH}>{h}</th>)}
          <th scope="col" className={TH}><span className="sr-only">Decide</span></th>
        </tr>
      </thead>
      <tbody>
        {rows.map(r => (
          <tr key={r.approval_id}>
            <td className={TD}>
              <span className="block font-semibold text-fg">{quoteRef(r)}</span>
              <span className="text-label text-fg-muted">{routeOf(r)}</span>
            </td>
            <td className={TD}>{r.snapshot.customer ?? '-'}</td>
            <td className={TD}>{r.requested_by_name ?? `Employee ${r.requested_by}`}</td>
            <td className={TD}><Margin row={r} /></td>
            <td className={TD}>
              <span className="flex flex-wrap items-center gap-1">
                {NEEDS[r.kind] ?? r.kind}
                {r.as_backup && <Badge tone="info">You: backup</Badge>}
              </span>
            </td>
            <td className={TD}>
              <span className="flex flex-wrap items-center gap-1">
                {time(r.created_at)}
                {r.overdue && <Badge tone="danger">Overdue</Badge>}
              </span>
            </td>
            <td className={TD}>
              <span className="flex justify-end gap-1.5">
                <Button size="sm" aria-label={`Reject ${quoteRef(r)}`} onClick={() => setDeciding({ row: r, decision: 'reject' })}>Reject</Button>
                <Button size="sm" variant="primary" aria-label={`Approve ${quoteRef(r)}`} onClick={() => setDeciding({ row: r, decision: 'approve' })}>Approve</Button>
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )

  const mineTable = (rows: ApprovalRow[]) => (
    <table className="w-full border-collapse text-control">
      <thead>
        <tr>{['Quote', 'Customer', 'Lowest margin', 'Status', 'Decided by', 'Reason / note'].map(h => <th key={h} scope="col" className={TH}>{h}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map(r => (
          <tr key={r.approval_id}>
            <td className={TD}><span className="font-semibold text-fg">{quoteRef(r)}</span></td>
            <td className={TD}>{r.snapshot.customer ?? '-'}</td>
            <td className={TD}>{pct(r.snapshot.lowest_margin_pct)}</td>
            <td className={TD}><Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge></td>
            <td className={TD}>{r.decided_by_name ?? '-'}</td>
            <td className={TD}>{r.reason || (r.status === 'pending' ? `Asked ${time(r.created_at)}` : r.note) || '-'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )

  const tabClass = ({ isSelected }: { isSelected: boolean }) => cn(
    'flex cursor-pointer items-center gap-1.5 border-0 border-b-2 px-3 py-2 text-control outline-none focus-visible:inset-ring-2 focus-visible:inset-ring-primary/25',
    isSelected ? 'border-primary font-semibold text-fg' : 'border-transparent text-fg-muted hover:text-fg',
  )

  return (
    <div className="mx-auto max-w-[1200px] p-6">
      <div className="mb-1 flex items-center gap-2">
        <CheckSquare size={18} aria-hidden="true" className="text-primary" />
        <h2 className="m-0 text-title font-bold text-fg">Approvals</h2>
      </div>
      <p className="m-0 mb-4 text-control text-fg-muted">
        {decides ? 'Quotes waiting for your decision, and the requests you made.' : 'The approvals you asked for.'}
      </p>

      <Tabs className={CARD} defaultSelectedKey={decides ? 'decide' : 'mine'}>
        <TabList aria-label="Approvals" className="flex border-b border-line-soft px-2">
          {decides && (
            <Tab id="decide" className={tabClass}>
              To decide
              {inbox && inbox.length > 0 && <span className="rounded-full bg-primary px-1.5 text-label leading-4 font-bold text-white">{inbox.length}</span>}
            </Tab>
          )}
          {asks && <Tab id="mine" className={tabClass}>My requests</Tab>}
        </TabList>
        {decides && (
          <TabPanel id="decide">
            {body(inbox, inboxTable, 'Nothing waiting for you.')}
            <p className="m-0 border-t border-line-soft px-3 py-2.5 text-label text-fg-muted">
              You never see your own requests here, or quotes you created. KYC reviews stay in your Workspace.
            </p>
          </TabPanel>
        )}
        {asks && <TabPanel id="mine">{body(mine, mineTable, "You haven't asked for any approvals.")}</TabPanel>}
      </Tabs>

      {deciding && (
        <DecideDialog row={deciding.row} initial={deciding.decision} onClose={() => setDeciding(null)} onDecided={decided} />
      )}
    </div>
  )
}

interface DecideProps {
  row: ApprovalRow
  initial: 'approve' | 'reject'
  onClose: () => void
  onDecided: (decision: 'approve' | 'reject') => void
}

/** Shows exactly what is approved: the quote's options as they were when approval was asked for. */
function DecideDialog({ row, initial, onClose, onDecided }: DecideProps) {
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState<'approve' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const options = row.snapshot.options ?? []

  const decide = async (decision: 'approve' | 'reject') => {
    setError(null)
    setSaving(decision)
    try {
      await apiDecideApproval(row.approval_id, decision, reason.trim() || undefined)
      onDecided(decision)
    } catch (err) {
      setError(errorText(err))
      setSaving(null)
    }
  }

  return (
    <Modal isOpen onClose={onClose} isDismissable={!saving} size="lg"
      title={`${initial === 'approve' ? 'Approve' : 'Reject'} ${quoteRef(row)}?`}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={!!saving}>Cancel</Button>
          <Button variant="danger" isPending={saving === 'reject'} disabled={!reason.trim() || saving === 'approve'}
            onClick={() => void decide('reject')}>Reject</Button>
          <Button variant="primary" isPending={saving === 'approve'} disabled={saving === 'reject'}
            onClick={() => void decide('approve')}>Approve</Button>
        </>
      )}>
      <p className="m-0 text-control text-fg-muted">
        {row.snapshot.customer ?? 'Customer'} · asked by {row.requested_by_name ?? `Employee ${row.requested_by}`} at {time(row.created_at)}
      </p>
      {row.note && <p className="m-0 text-control text-fg-label italic">"{row.note}"</p>}
      {options.length > 0 && (
        <table className="w-full border-collapse text-control">
          <thead>
            <tr>{['Container', 'Base', 'Quoted', 'Margin'].map(h => <th key={h} scope="col" className={TH}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {options.map((o, i) => (
              <tr key={i}>
                <td className={TD}>{o.container_type ?? '-'}{o.qty ? ` × ${o.qty}` : ''}</td>
                <td className={TD}>{o.amt == null ? '-' : formatMoney(Number(o.amt), o.currency)}</td>
                <td className={TD}>{o.final_amt == null ? '-' : formatMoney(Number(o.final_amt), o.currency)}</td>
                <td className={TD}>{pct(o.margin_pct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Field label="Reason (needed to reject)">
        {ids => <Textarea {...ids} rows={2} maxLength={300} value={reason} onChange={e => setReason(e.target.value)} />}
      </Field>
      {error && <p role="alert" className="m-0 text-control text-danger">{error}</p>}
    </Modal>
  )
}
