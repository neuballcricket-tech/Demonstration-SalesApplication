import { Fragment, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Inquiry, Customer, ContainerLine } from '../../../types'
import { Button, Tooltip } from '../../ui'
import { labelClass } from '../../ui/controlStyles'
import { cn } from '../../../lib/cn'
import { formatMoney } from '../../../lib/money'
import { DETAIL_LABEL, DETAIL_VALUE, DETAIL_META } from './constants'

// An all-in label ("EUR 1,700.00 + USD 30.00") with each amount on one line: it may break only at " + ".
export function MoneyParts({ label }: { label: string }) {
  return <>{label.split(' + ').map((part, i) => <Fragment key={i}>{i > 0 && ' + '}<span className="whitespace-nowrap">{part}</span></Fragment>)}</>
}

// A label / value line of the rate brief document.
export function BriefRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between py-0.5 text-control">
      <span className="text-fg-muted">{label}</span>
      <strong className="font-semibold text-fg">{children}</strong>
    </div>
  )
}

// The inquiry details panel (left column of the rate options and manual entry views).
export function InquiryDetailsPanel({ inquiry, container, custData, dest, allContainers, containerLabel }: {
  inquiry: Inquiry
  container?: ContainerLine
  custData?: Customer
  dest?: string
  allContainers: { qty: number; type: string }[]
  containerLabel: string
}) {
  const containers = inquiry.containers && inquiry.containers.length > 0
    ? inquiry.containers
    : null

  return (
    <div className="mr-6 flex w-[248px] shrink-0 flex-col gap-3.5 border-r border-line-soft pr-5">
      <div className="text-label font-bold tracking-label text-fg-muted uppercase">
        Inquiry · {inquiry.id}
      </div>

      <div>
        <div className={DETAIL_LABEL}>Customer</div>
        <div className="text-control font-bold text-fg">{inquiry.customer_name}</div>
        {custData?.tier && <div className="mt-px text-label text-accent">{custData.tier}</div>}
      </div>

      <div>
        <div className={DETAIL_LABEL}>Origin</div>
        <div className={DETAIL_VALUE}>{inquiry.origin}</div>
      </div>

      {/* Container breakdown: tabular when multi-container, simple when single */}
      <div>
        <div className={DETAIL_LABEL}>
          {(containers ? containers.length : 1) > 1 ? 'Containers' : 'Container'}
        </div>
        {containers ? (
          <table className="w-full border-collapse text-label">
            <thead>
              <tr className="text-fg-muted">
                <th className="pb-1 pr-1 text-left font-normal">Dest</th>
                <th className="pb-1 pr-1 text-left font-normal">Type</th>
                <th className="pb-1 pr-1 text-right font-normal">Qty</th>
                <th className="pb-1 text-left font-normal">Commodity</th>
              </tr>
            </thead>
            <tbody>
              {containers.map((c, ci) => (
                <tr key={ci} className="border-t border-line-soft text-fg">
                  <td className="py-1 pr-1 font-semibold">{c.destination || dest || '-'}</td>
                  <td className="py-1 pr-1">{c.containerType}</td>
                  <td className="py-1 pr-1 text-right">{c.quantity}</td>
                  <td className="truncate py-1 text-fg-muted">{c.commodityType || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <>
            <div className={DETAIL_VALUE}>{containerLabel || '-'}</div>
            {dest && <div className={DETAIL_META}>→ {dest}</div>}
            {(container?.commodityType || inquiry.commodity_type) && (
              <div className={DETAIL_META}>{container?.commodityType || inquiry.commodity_type}</div>
            )}
            {(container?.weight || inquiry.cargo_weight) && (
              <div className="mt-px text-label text-fg-muted">{container?.weight || inquiry.cargo_weight} kg</div>
            )}
          </>
        )}
      </div>

      <div className="h-px bg-line-soft" />

      <div>
        <div className={DETAIL_LABEL}>Cargo Ready</div>
        <div className={cn(DETAIL_VALUE, !inquiry.cargo_ready_date && 'text-fg-muted')}>
          {inquiry.cargo_ready_date || 'Not set'}
        </div>
      </div>

      <div>
        <div className={DETAIL_LABEL}>Service Mode</div>
        <div className="text-control text-fg">
          {inquiry.delivery_type === 'door-to-door' ? 'Door-to-Door' : 'Port-to-Port'}
        </div>
      </div>

      {inquiry.incoterm && (
        <div>
          <div className={DETAIL_LABEL}>Incoterm</div>
          <div className="text-control text-fg">{inquiry.incoterm}</div>
        </div>
      )}

      {inquiry.priority && (
        <div>
          <div className={DETAIL_LABEL}>Priority</div>
          <div className="text-control text-fg">{inquiry.priority}</div>
        </div>
      )}

      {inquiry.preferred_rate != null && (
        <div>
          <div className={DETAIL_LABEL}>Target Rate</div>
          <div className="text-control font-bold text-success">{formatMoney(inquiry.preferred_rate, 'USD')}</div>
        </div>
      )}

      {inquiry.preferred_liners && inquiry.preferred_liners.length > 0 && (
        <div>
          <div className="mb-1 text-label text-fg-muted">Preferred Liners</div>
          <div className="flex flex-col gap-0.5">
            {inquiry.preferred_liners.map(l => (
              <span key={l} className="text-label font-semibold text-primary">{l}</span>
            ))}
          </div>
        </div>
      )}

      {inquiry.request && (
        <div>
          <div className={DETAIL_LABEL}>Request</div>
          <div className="text-label leading-normal text-fg-label">{inquiry.request}</div>
        </div>
      )}
    </div>
  )
}

/** Thin rule with a centred section title, above the schedule rate tables. */
export function RateSectionDivider({ title, selectedCount }: { title: string; selectedCount: number }) {
  return (
    <div className="mt-0.5 flex items-center gap-2.5">
      <div className="h-px flex-1 bg-line-soft" />
      <span className="text-label font-bold tracking-label text-accent uppercase">{title}</span>
      {selectedCount > 0 && <span className="text-label font-semibold text-success">{selectedCount} selected</span>}
      <div className="h-px flex-1 bg-line-soft" />
    </div>
  )
}

// Manual rate entry pieces.
export function SectionTitle({ action, children }: { action?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-7 items-center gap-2 border-b border-line-soft pb-2 text-label font-bold tracking-label text-fg-muted uppercase">
      {children}
      {action && <span className="ml-auto">{action}</span>}
    </div>
  )
}

/** Column heading above the container-rate rows. */
export function ColumnLabel({ required, children }: { required?: boolean; children: ReactNode }) {
  return (
    <span className={labelClass}>
      {children}
      {required && <span aria-hidden="true" className="ml-0.5 text-danger">*</span>}
    </span>
  )
}

/** Icon-only "Remove" button. The tooltip is left off while disabled: a disabled button cannot be focused or hovered. */
export function RemoveButton({ label, size = 'md', disabled, onClick }: { label: string; size?: 'sm' | 'md'; disabled?: boolean; onClick: () => void }) {
  const button = (
    <Button variant="ghost" size={size} className={size === 'sm' ? 'w-7 shrink-0 px-0' : 'w-8 px-0'} icon={<X size={14} aria-hidden="true" />} aria-label={label} disabled={disabled} onClick={onClick} />
  )
  return disabled ? button : <Tooltip content="Remove">{button}</Tooltip>
}
