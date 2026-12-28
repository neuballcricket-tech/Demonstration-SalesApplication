import { useMemo, useState } from 'react'
import { Users, ShieldAlert, AlertTriangle, Edit3, UserCog } from 'lucide-react'
import { EMPLOYEES, type Inquiry, type Customer, type CustomerTier, type CustomerType } from '../../types'
import CustomerEditModal from '../shared/CustomerEditModal'
import CustomerOwnersModal from '../shared/CustomerOwnersModal'
import { Badge, Button, EmptyState, Tooltip, type BadgeProps } from '../ui'
import { cn } from '../../lib/cn'

type Tone = BadgeProps['tone']

const CTYPE_TONE: Record<CustomerType, Tone> = {
  'Shipper': 'info',
  'Buyer':   'orange',
  'Agent':   'neutral',
  'Trader':  'warning',
}

interface CustomersProps {
  inquiries: Inquiry[]
  customers: Customer[]
  /** Resolves once saved; rejects after App has shown the error */
  onUpdateCustomer: (customerName: string, patch: Partial<Omit<Customer, 'id'>>) => Promise<void>
  onFlash: (msg: string) => void
  /** Whether the user may edit customers (customer.edit E): the Edit button is left out otherwise */
  canEdit: boolean
  /** customer.assign_sales A: may add or end sales owners in the Owners window */
  canAssignSales: boolean
  /** customer.assign_cs E: may add or end CS owners in the Owners window */
  canAssignCs: boolean
}

interface CustomerRow extends Customer {
  totalInquiries: number
  pending: number
  completed: number
  channels: Set<string>
  lastContact: string
}

const TIER_TONE: Record<CustomerTier, Tone> = {
  'Key Account': 'info',
  'Regular':     'neutral',
  'Walk-in':     'orange',
}

const CARD = 'rounded-card border border-line-soft bg-surface'
const TH = 'border-0 border-b border-line px-2 py-2.5 text-left align-bottom text-label font-semibold tracking-label text-fg-label uppercase'
const TD = 'px-2 py-3 align-middle'

// Order tiers Key Account → Regular → Walk-in when sorting.
const TIER_ORDER: Record<CustomerTier, number> = { 'Key Account': 0, 'Regular': 1, 'Walk-in': 2 }

export default function Customers({ inquiries, customers, onUpdateCustomer, onFlash, canEdit, canAssignSales, canAssignCs }: CustomersProps) {
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)
  const [ownersOf, setOwnersOf] = useState<Customer | null>(null)
  const rows = useMemo<CustomerRow[]>(() => {
    // Aggregate inquiry stats per customer name (case-insensitive).
    const stats = new Map<string, { totalInquiries: number; pending: number; completed: number; channels: Set<string>; lastContact: string }>()
    for (const inq of inquiries) {
      const key = inq.customer_name.toLowerCase()
      const existing = stats.get(key) ?? { totalInquiries: 0, pending: 0, completed: 0, channels: new Set<string>(), lastContact: '' }
      existing.totalInquiries += 1
      if (inq.status === 'pending') existing.pending += 1
      else existing.completed += 1
      existing.channels.add(inq.channel ?? 'Unknown')
      if (inq.created_at > existing.lastContact) existing.lastContact = inq.created_at
      stats.set(key, existing)
    }

    return customers
      .map(c => ({
        ...c,
        ...(stats.get(c.name.toLowerCase()) ?? { totalInquiries: 0, pending: 0, completed: 0, channels: new Set<string>(), lastContact: '' }),
      }))
      .sort((a, b) => {
        // Blacklisted at bottom; otherwise by tier, then last contact.
        if (a.blacklisted !== b.blacklisted) return a.blacklisted ? 1 : -1
        if (a.tier !== b.tier) return TIER_ORDER[a.tier] - TIER_ORDER[b.tier]
        return a.lastContact > b.lastContact ? -1 : 1
      })
  }, [inquiries, customers])

  const blacklistedCount = customers.filter(c => c.blacklisted).length
  const creditHoldCount = customers.filter(c => c.credit_hold).length

  return (
    <div className="mx-auto max-w-[1200px] p-6">
      <div className="mb-4 flex items-center gap-2">
        <Users size={18} aria-hidden="true" className="text-primary" />
        <h2 className="m-0 text-title font-bold text-fg">Customers</h2>
        <span className="ml-2 text-label text-fg-muted">
          {customers.length} customers · {blacklistedCount} blacklisted · {creditHoldCount} on credit hold
        </span>
      </div>

      {/* Phase 7.3 - Customer Portal placeholder. Per the meeting, low-volume customers
          won't log in, so the system also auto-emails. The portal is Phase 2 in the
          meeting's roadmap; this banner just signals the planned integration. */}
      <div className="mb-4 flex items-center justify-between gap-3 rounded-card border border-dashed border-line bg-canvas px-4 py-3">
        <div>
          <div className="mb-0.5 text-control font-bold text-primary">🌐 Customer Portal · Phase 2</div>
          <div className="text-label text-fg-muted">
            Tracking dashboard, document downloads, and quote management for customers - optional login;
            non-portal customers receive the same updates by automated email.
          </div>
        </div>
        <Button disabled>Preview portal</Button>
      </div>

      <div className={cn(CARD, 'overflow-x-auto p-4')}>
        <table className="w-full border-collapse text-control">
          <thead>
            <tr>
              <th className={TH}>Customer</th>
              <th className={TH}>Type</th>
              <th className={TH}>Location</th>
              <th className={TH}>Tier</th>
              <th className={TH}>Payment</th>
              <th className={TH}>Min Margin</th>
              <th className={TH}>Status</th>
              <th className={TH}>Salesperson</th>
              <th className={TH}>Inquiries</th>
              <th className={TH}>Last Contact</th>
              <th className={TH}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(c => {
              const blocked = c.blacklisted
              const warned = c.credit_hold && !c.blacklisted
              return (
                <tr
                  key={c.id}
                  className={cn('border-0 border-b border-line-soft', blocked && 'bg-danger-bg opacity-85', warned && 'bg-warning-bg')}
                >
                  <td className={cn(TD, 'font-semibold text-fg')}>
                    {c.name}
                    <div className="mt-0.5 text-label font-normal text-fg-muted">
                      {c.id}{c.contact_person ? ` · ${c.contact_person}` : ''}
                    </div>
                    {c.notes && (
                      <div className="mt-0.5 text-label font-normal text-fg-muted italic">
                        {c.notes}
                      </div>
                    )}
                  </td>
                  <td className={TD}>
                    {c.customer_type ? <Badge tone={CTYPE_TONE[c.customer_type]}>{c.customer_type}</Badge> : <span className="text-fg-muted">-</span>}
                  </td>
                  <td className={cn(TD, 'whitespace-nowrap text-fg-label')}>
                    {c.location}
                  </td>
                  <td className={TD}>
                    <Badge tone={TIER_TONE[c.tier]}>{c.tier}</Badge>
                  </td>
                  <td className={cn(TD, 'text-fg-label')}>{c.payment_terms}</td>
                  <td className={cn(TD, 'font-semibold text-fg-label')}>{c.min_margin_pct}%</td>
                  <td className={TD}>
                    {blocked && (
                      <Badge tone="danger" className="gap-1">
                        <ShieldAlert size={11} aria-hidden="true" /> Blacklisted
                      </Badge>
                    )}
                    {warned && (
                      <Badge tone="warning" className="gap-1">
                        <AlertTriangle size={11} aria-hidden="true" /> Credit Hold
                      </Badge>
                    )}
                    {!blocked && !warned && <span className="text-fg-muted">-</span>}
                  </td>
                  <td className={cn(TD, 'text-label text-fg-label')}>
                    {c.assigned_salesperson_id ? (EMPLOYEES.find(e => e.id === c.assigned_salesperson_id)?.name ?? '-') : '-'}
                  </td>
                  <td className={cn(TD, 'whitespace-nowrap text-fg-label')}>
                    {c.totalInquiries}
                    {c.pending > 0 && (
                      <Badge tone="warning" className="ml-1.5">{c.pending} pending</Badge>
                    )}
                  </td>
                  <td className={cn(TD, 'text-fg-muted')}>{c.lastContact || '-'}</td>
                  <td className={cn(TD, 'whitespace-nowrap')}>
                    {/^\d+$/.test(c.id) && (
                      <Tooltip content="Owners">
                        <Button size="sm" className="mr-1 w-7 px-0" icon={<UserCog size={12} aria-hidden="true" />}
                          aria-label={`Owners of ${c.name}`} onClick={() => setOwnersOf(c)} />
                      </Tooltip>
                    )}
                    {canEdit && (
                      <Tooltip content="Edit Customer">
                        <Button size="sm" className="w-7 px-0" icon={<Edit3 size={12} aria-hidden="true" />}
                          aria-label={`Edit customer ${c.name}`} onClick={() => setEditingCustomer(c)} />
                      </Tooltip>
                    )}
                  </td>
                </tr>
              )
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={11} className="p-0">
                  <EmptyState title="No customers yet." />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editingCustomer && (
        <CustomerEditModal
          customer={editingCustomer}
          onSave={(name, patch) => { onUpdateCustomer(name, patch).then(() => onFlash(`Updated customer ${name}`), () => {}) }}
          onClose={() => setEditingCustomer(null)}
        />
      )}

      {ownersOf && (
        <CustomerOwnersModal
          cliId={Number(ownersOf.id)}
          customerName={ownersOf.name}
          canAssignSales={canAssignSales}
          canAssignCs={canAssignCs}
          onClose={() => setOwnersOf(null)}
          onFlash={onFlash}
        />
      )}
    </div>
  )
}
