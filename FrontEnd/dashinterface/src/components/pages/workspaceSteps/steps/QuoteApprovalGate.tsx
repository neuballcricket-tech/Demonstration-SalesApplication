import { useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { CheckCircle2, Clock, ShieldAlert, XCircle } from 'lucide-react'
import {
  apiAskQuoteApproval, apiCancelApproval, apiQuoteApproval, announceApprovalsChanged, type QuoteApprovalStatus,
} from '../../../../api'
import { RoleContext } from '../../../../RoleContext'
import { Button, Field, Textarea } from '../../../ui'
import { cn } from '../../../../lib/cn'

/** How often a waiting request is checked for its answer. */
const WAITING_REFRESH_MS = 30_000

interface QuoteApprovalGateProps {
  /** The saved quote; null before it is saved, when there is nothing to check. */
  quoteId: number | null
  onFlash: (message: string) => void
  /** The send controls; canSend is false while the quote waits for, or lacks, a margin approval. */
  children: (canSend: boolean) => ReactNode
}

const pct = (value: string | null) => `${Number(value).toLocaleString('en', { maximumFractionDigits: 2 })}%`
const time = (iso: string | null) => iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''
const quoted = (text: string | null) => text ? `"${text}" ` : ''

/** Who approves, and why: the copy of mockup A. */
function needs(s: QuoteApprovalStatus): { title: string; detail: string; approvers: string } {
  if (s.required === 'below_margin') {
    return {
      title: "This quote needs a Sales Manager's approval",
      detail: `Lowest margin is ${pct(s.lowest_margin_pct)}, below the ${pct(s.target_pct)} target. Ask before sending it to the customer.`,
      approvers: "the Sales Manager of this customer's sales team or the Sales Head can approve.",
    }
  }
  const title = "This quote needs the Sales Head's approval"
  const approvers = 'the Sales Head can approve.'
  if (s.lowest_margin_pct === null) {
    return { title, approvers, detail: "A price has no base cost, so its margin can't be worked out. Ask before sending it to the customer." }
  }
  if (Number(s.lowest_margin_pct) <= 0) {
    return { title, approvers, detail: `Lowest margin is ${pct(s.lowest_margin_pct)}. Zero or negative margin always needs the Sales Head.` }
  }
  return { title, approvers, detail: `Lowest margin is ${pct(s.lowest_margin_pct)}, below the ${pct(s.floor_pct)} floor. Ask before sending it to the customer.` }
}

export function QuoteApprovalGate({ quoteId, onFlash, children }: QuoteApprovalGateProps) {
  const me = useContext(RoleContext)?.activeEmployee.id
  // The last answer and the quote it is for; null status when it could not load
  const [answer, setAnswer] = useState<{ quoteId: number; status: QuoteApprovalStatus | null } | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    if (quoteId === null) return Promise.resolve()
    return apiQuoteApproval(quoteId).then(
      status => setAnswer({ quoteId, status }),
      err => { console.error('[Workspace] Failed to load quote approval:', err); setAnswer({ quoteId, status: null }) },
    )
  }, [quoteId])

  useEffect(() => { void load() }, [load])

  // Until the first answer for this quote the send controls wait; if it can't load, the server's own check on sending decides
  const loaded = quoteId === null || answer?.quoteId === quoteId
  const status = loaded && quoteId !== null ? answer?.status ?? null : null
  const request = status?.request ?? null
  const waiting = request?.status === 'pending'
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => void load(), WAITING_REFRESH_MS)
    return () => clearInterval(timer)
  }, [waiting, load])

  const act = (run: () => Promise<unknown>) => {
    setBusy(true)
    run()
      .then(() => { announceApprovalsChanged(); return load() })
      .catch(err => onFlash(err instanceof Error ? err.message : 'Could not update the approval. Please try again.'))
      .finally(() => setBusy(false))
  }

  const canSend = !loaded ? false : status === null || status.can_send
  if (!status || status.required === null) return <>{children(canSend)}</>

  const need = needs(status)
  const approved = request?.status === 'approved' && status.can_send
  const rejected = request?.status === 'rejected'
  // No request, a cancelled one, or an approval that no longer covers the quote (the limits moved): ask (again)
  const asking = !waiting && !approved && !rejected

  return (
    <>
      <section aria-label="Approval" className={cn(
        'flex flex-col gap-2 rounded-card border px-3.5 py-3',
        approved ? 'border-success-line bg-success-bg' : rejected ? 'border-danger-line bg-danger-bg' : 'border-warning-line bg-warning-bg',
      )}>
        {asking && (
          <>
            <Title icon={<ShieldAlert size={15} aria-hidden="true" className="text-warning-fg" />}>{need.title}</Title>
            <p className="m-0 text-label leading-snug text-fg-label">{need.detail}</p>
            <Field label="Note for the approver (optional)">
              {ids => <Textarea {...ids} rows={2} maxLength={300} value={note} onChange={e => setNote(e.target.value)} />}
            </Field>
            <div>
              <Button variant="primary" isPending={busy} onClick={() => act(() => apiAskQuoteApproval(status.quote_id, note))}>
                Ask for approval
              </Button>
            </div>
          </>
        )}
        {waiting && request && (
          <>
            <Title icon={<Clock size={15} aria-hidden="true" className="text-warning-fg" />}>Waiting for approval</Title>
            <p className="m-0 text-label leading-snug text-fg-label">
              Asked {time(request.created_at)} · {need.approvers} You'll see the answer here.
            </p>
            {request.requested_by === me && (
              <div>
                <Button isPending={busy} onClick={() => act(() => apiCancelApproval(request.approval_id))}>Cancel request</Button>
              </div>
            )}
          </>
        )}
        {approved && request && (
          <>
            <Title icon={<CheckCircle2 size={15} aria-hidden="true" className="text-success-fg" />}>Approved by {request.decided_by_name ?? 'an approver'}</Title>
            <p className="m-0 text-label leading-snug text-fg-label">
              {request.decided_at ? `${time(request.decided_at)} · ` : ''}{quoted(request.reason)}You can send it now.
            </p>
          </>
        )}
        {rejected && request && (
          <>
            <Title icon={<XCircle size={15} aria-hidden="true" className="text-danger" />}>Not approved by {request.decided_by_name ?? 'an approver'}</Title>
            <p className="m-0 text-label leading-snug text-fg-label">
              {quoted(request.reason)}Change the margins in Prepare Quotation, then ask again.
            </p>
          </>
        )}
      </section>
      {children(canSend)}
    </>
  )
}

function Title({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return <p className="m-0 flex items-center gap-1.5 text-control font-bold text-fg">{icon}{children}</p>
}
