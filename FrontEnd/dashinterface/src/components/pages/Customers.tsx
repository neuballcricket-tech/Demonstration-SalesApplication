import { useMemo, useState } from 'react'
import { Users, Edit3, CheckCircle2, XCircle, UserCog } from 'lucide-react'
import { EMPLOYEES, type Inquiry, type CustomerType, type ClientRecord } from '../../types'
import type { ClientPatch } from '../../api'
import ClientEditModal from './ClientEditModal'
import CustomerOwnersModal from '../shared/CustomerOwnersModal'
import { HiddenValue } from '../shared/HiddenValue'
import { isMasked } from '../../lib/masked'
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
  clientList: ClientRecord[]
  onUpdateCustomer: (cliId: number, patch: ClientPatch) => Promise<void>
  onFlash: (msg: string) => void
  /** Whether the user may edit customers (customer.edit E): the Edit button is left out otherwise */
  canEdit: boolean
  /** customer.assign_sales A: may add or end sales owners in the Owners window */
  canAssignSales: boolean
  /** customer.assign_cs E: may add or end CS owners in the Owners window */
  canAssignCs: boolean
}

interface CustomerRow {
  client: ClientRecord
  totalInquiries: number
  pending: number
  completed: number
  channels: Set<string>
  lastContact: string
}

const CARD = 'rounded-card border border-line-soft bg-surface'
const TH = 'border-0 border-b border-line px-2 py-2.5 text-left align-bottom text-label font-semibold tracking-label text-fg-label uppercase'
const TD = 'px-2 py-3 align-middle'

export default function Customers({ inquiries, clientList, onUpdateCustomer, onFlash, canEdit, canAssignSales, canAssignCs }: CustomersProps) {
  const [editingCustomer, setEditingCustomer] = useState<ClientRecord | null>(null)
  const [ownersOf, setOwnersOf] = useState<ClientRecord | null>(null)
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

    return clientList
      .map(cl => {
        return {
          client: cl,
          ...(stats.get(cl.name.toLowerCase()) ?? { totalInquiries: 0, pending: 0, completed: 0, channels: new Set<string>(), lastContact: '' }),
        }
      })
      .sort((a, b) => a.lastContact > b.lastContact ? -1 : 1)
  }, [inquiries, clientList])

  return (
    <div className="mx-auto max-w-[1200px] p-6">
      <div className="mb-4 flex items-center gap-2">
        <Users size={18} aria-hidden="true" className="text-primary" />
        <h2 className="m-0 text-title font-bold text-fg">Customers</h2>
        <span className="ml-2 text-label text-fg-muted">
          {clientList.length} customers
        </span>
      </div>

      <div className={cn(CARD, 'overflow-x-auto p-4')}>
        <table className="w-full border-collapse text-control">
          <thead>
            <tr>
              <th className={TH}>Customer</th>
              <th className={TH}>Type</th>
              <th className={TH}>Location</th>
              <th className={TH}>KYC</th>
              <th className={TH}>Credit Limit</th>
              <th className={TH}>Contacts</th>
              <th className={TH}>Assigned To</th>
              <th className={TH}>Inquiries</th>
              <th className={TH}>Last Contact</th>
              <th className={TH}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const cl = r.client
              const primaryContact = cl.contacts?.[0]
              const location = [cl.addr_city, cl.addr_country].filter(Boolean).join(', ')
              return (
                <tr
                  key={cl.cli_id}
                  className="border-0 border-b border-line-soft"
                >
                  <td className={cn(TD, 'font-semibold text-fg')}>
                    {cl.name}
                    <div className="mt-0.5 text-label font-normal text-fg-muted">
                      ID {cl.cli_id}{cl.vat_no ? ` · VAT ${cl.vat_no}` : ''}{cl.tin ? ` · TIN ${cl.tin}` : ''}
                    </div>
                  </td>
                  <td className={TD}>
                    {cl.client_type ? <Badge tone={CTYPE_TONE[cl.client_type as CustomerType] ?? 'neutral'}>{cl.client_type}</Badge> : <span className="text-fg-muted">-</span>}
                  </td>
                  <td className={cn(TD, 'whitespace-nowrap text-fg-label')}>
                    {location || '-'}
                  </td>
                  <td className={TD}>
                    {cl.kyc_completed
                      ? <Badge tone="success" className="gap-1"><CheckCircle2 size={11} aria-hidden="true" /> Approved</Badge>
                      : <Badge tone="neutral" className="gap-1"><XCircle size={11} aria-hidden="true" /> Pending</Badge>
                    }
                  </td>
                  <td className={cn(TD, 'whitespace-nowrap text-fg-label')}>
                    {isMasked(cl, 'credit_limit')
                      ? <HiddenValue hint="Only Finance can see or change this." />
                      : cl.credit_limit != null ? cl.credit_limit.toLocaleString() : '-'}
                  </td>
                  <td className={cn(TD, 'text-fg-label')}>
                    {primaryContact ? (
                      <div>
                        <div className="text-fg">{primaryContact.name}</div>
                        <div className="text-label text-fg-muted">
                          {primaryContact.designation ?? ''}
                          {primaryContact.email ? ` · ${primaryContact.email}` : ''}
                          {primaryContact.phone ? ` · ${primaryContact.phone}` : ''}
                        </div>
                      </div>
                    ) : <span className="text-fg-muted">-</span>}
                    {(cl.contacts?.length ?? 0) > 1 && (
                      <span className="ml-1 text-label text-fg-muted">+{cl.contacts.length - 1} more</span>
                    )}
                  </td>
                  <td className={cn(TD, 'text-label text-fg-label')}>
                    {cl.assigned_to ? (EMPLOYEES.find(e => e.id === cl.assigned_to)?.name ?? `#${cl.assigned_to}`) : '-'}
                  </td>
                  <td className={cn(TD, 'whitespace-nowrap text-fg-label')}>
                    {r.totalInquiries}
                    {r.pending > 0 && (
                      <Badge tone="warning" className="ml-1.5">{r.pending} pending</Badge>
                    )}
                  </td>
                  <td className={cn(TD, 'text-fg-muted')}>{r.lastContact || '-'}</td>
                  <td className={cn(TD, 'whitespace-nowrap')}>
                    <Tooltip content="Owners">
                      <Button size="sm" className="mr-1 w-7 px-0" icon={<UserCog size={12} aria-hidden="true" />}
                        aria-label={`Owners of ${cl.name}`} onClick={() => setOwnersOf(cl)} />
                    </Tooltip>
                    {canEdit && (
                      <Tooltip content="Edit Customer">
                        <Button size="sm" icon={<Edit3 size={12} aria-hidden="true" />}
                          aria-label={`Edit customer ${cl.name}`} onClick={() => setEditingCustomer(cl)}>Edit</Button>
                      </Tooltip>
                    )}
                  </td>
                </tr>
              )
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={10} className="p-0">
                  <EmptyState title="No customers yet." />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editingCustomer && (
        <ClientEditModal
          client={editingCustomer}
          onSave={async patch => {
            await onUpdateCustomer(editingCustomer.cli_id, patch)
            onFlash(`Updated customer ${patch.name ?? editingCustomer.name}`)
            setEditingCustomer(null)
          }}
          onClose={() => setEditingCustomer(null)}
        />
      )}

      {ownersOf && (
        <CustomerOwnersModal
          cliId={ownersOf.cli_id}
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
