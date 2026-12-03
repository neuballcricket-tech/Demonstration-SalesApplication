import { useId, type ReactNode } from "react"
import { FileText, X, User, Mail, MessageCircle, ChevronDown } from "lucide-react"
import { ROLE_LABELS, type Booking, type ReleaseOrderFields, type ActivityEntry } from "../../../../types"
import { empName } from "../utils"
import { Button, Checkbox, FileButton, Tooltip } from "../../../ui"
import { labelClass } from "../../../ui/controlStyles"
import { cn } from "../../../../lib/cn"
import { SELECTED_TOGGLE } from "./styles"

/** Navy title bar at the top of a step form. */
export function StepHeader({ icon, title, subtitle, className }: { icon?: ReactNode; title: string; subtitle?: string; className?: string }) {
  return (
    <div className={cn('flex min-h-9 items-center gap-2 rounded-card bg-primary px-4 py-1 text-white', className)}>
      {icon}
      <h2 className="m-0 text-label font-bold tracking-label text-white uppercase">{title}</h2>
      {subtitle && <span className="ml-1 text-label text-white opacity-80">{subtitle}</span>}
    </div>
  )
}

/** Sub-heading above a group of fields. */
export function SectionHead({ children }: { children: ReactNode }) {
  return (
    <h3 className="m-0 border-b border-line-soft pb-2 text-label font-bold tracking-label text-fg-muted uppercase">
      {children}
    </h3>
  )
}

/** Read-only value from the client registry (KYC). */
export function RegistryValue({ label, strong, className, children }: { label: string; strong?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <div className="mb-0.5 text-label text-fg-muted">{label}</div>
      <div className={cn('text-control text-fg', strong && 'font-semibold')}>{children}</div>
    </div>
  )
}

/** Label-cell row of a summary table (Prepare Quotation, booking and release order details). */
export function SummaryRow({ label, strong = true, className, children }: { label: string; strong?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={cn('grid grid-cols-[140px_1fr] border-b border-line-soft', className)}>
      <div className={cn(labelClass, 'flex items-center border-r border-line-soft bg-canvas px-3 py-2')}>{label}</div>
      <div className={cn('px-2.5 py-2 text-control text-fg', strong && 'font-semibold')}>{children}</div>
    </div>
  )
}

/** Collapsible release order summary above the Cut Offs and Cut Off Reminder forms. */
export function ReleaseOrderReference({ ro, bkg, collapsed, onToggle }: { ro: ReleaseOrderFields; bkg: Booking; collapsed: boolean; onToggle: () => void }) {
  const rows: [string, string | undefined][] = [
    ['Reference No.', ro.reference_nbr],
    ['Pick Up Date', ro.pickup_empty_date],
    ['Valid Until', ro.validity_expiration_date],
    ['Depot', ro.pickup_depot],
    ['Depot Address', ro.pickup_depot_address],
    ['Vessel', bkg.vessel_name],
    ['Voyage', bkg.voyage_number],
    ['Cut-Off', ro.cut_off_date],
    ['ETD', ro.etd],
    ['ETA', ro.eta],
    ['Container', `${bkg.quantity}x ${bkg.container_type}`],
    ['Cargo', ro.cargo_description],
    ['Weight', ro.cargo_weight ? `${ro.cargo_weight} kg` : undefined],
  ]
  return (
    <div className="overflow-hidden rounded-card border border-line-soft">
      <button type="button" aria-expanded={!collapsed} onClick={onToggle}
        className="flex w-full items-center justify-between border-none bg-primary-subtle px-3 py-2 text-label hover:bg-surface-hover">
        <span className="flex items-center gap-1.5 font-bold tracking-label text-primary uppercase">
          <FileText size={12} aria-hidden="true" /> Release Order Reference
        </span>
        <span className="flex items-center gap-1.5">
          <span className="font-mono text-fg-muted">{ro.reference_nbr}</span>
          <ChevronDown size={14} aria-hidden="true" className={cn('text-primary transition-transform', collapsed && '-rotate-90')} />
        </span>
      </button>
      {!collapsed && (
        <div className="border-t border-line-soft">
          {rows.filter(([, v]) => v).map(([label, value]) => (
            <SummaryRow key={label} label={label} strong={false} className="last:border-b-0">{value}</SummaryRow>
          ))}
        </div>
      )}
    </div>
  )
}

/** Email / WhatsApp toggle group. */
export function SendMethodToggle({ id, label, value, onSelect }: { id: string; label: string; value: 'email' | 'whatsapp'; onSelect: (m: 'email' | 'whatsapp') => void }) {
  return (
    <div className="flex flex-col gap-1">
      <span id={id} className={labelClass}>{label}</span>
      <div role="group" aria-labelledby={id} className="flex gap-2">
        <Button aria-pressed={value === 'email'} className={cn(value === 'email' && SELECTED_TOGGLE)}
          icon={<Mail size={14} aria-hidden="true" />} onClick={() => onSelect('email')}>
          Email
        </Button>
        <Button aria-pressed={value === 'whatsapp'} className={cn(value === 'whatsapp' && SELECTED_TOGGLE)}
          icon={<MessageCircle size={14} aria-hidden="true" />} onClick={() => onSelect('whatsapp')}>
          WhatsApp
        </Button>
      </div>
    </div>
  )
}

/** Single-choice group of toggle buttons whose labels are their values (Freight, Shipped on Board, Vessel Schedule Type). */
export function ToggleGroup<T extends string>({ label, options, value, onSelect, stretch }: {
  label: string; options: readonly T[]; value: string; onSelect: (v: T) => void; stretch?: boolean
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <span id={id} className={labelClass}>{label}</span>
      <div role="group" aria-labelledby={id} className="flex gap-2">
        {options.map(o => (
          <Button key={o} aria-pressed={value === o} className={cn(stretch && 'flex-1', value === o && SELECTED_TOGGLE)}
            onClick={() => onSelect(o)}>
            {o}
          </Button>
        ))}
      </div>
    </div>
  )
}

/** "I confirm that I have sent…" checkbox in a tinted box (info for email, success for WhatsApp). */
export function ConfirmCheck({ tone, checked, onChange, hint, children }: { tone: 'info' | 'success'; checked: boolean; onChange: (v: boolean) => void; hint: string; children: ReactNode }) {
  return (
    <div className={cn('rounded-card border px-3.5 py-2.5', tone === 'info' ? 'border-info-line bg-info-bg' : 'border-success-line bg-success-bg')}>
      <Checkbox checked={checked} onChange={onChange} className="items-start">
        <span className="leading-4 text-fg-label">
          {children}
          <span className="mt-0.5 block text-label text-fg-muted">{hint}</span>
        </span>
      </Checkbox>
    </div>
  )
}

/** File picker plus the chosen file's name and a remove button. */
export function FileAttach({ accept, label, fileName, onFile, onRemove, describedBy }: {
  accept: string; label: string; fileName: string; onFile: (file: File) => void; onRemove: () => void; describedBy?: string
}) {
  return (
    <div className="flex items-center gap-2">
      <FileButton accept={accept} aria-describedby={describedBy}
        onSelect={files => { const file = files[0]; if (file) onFile(file) }}>
        {fileName ? 'Replace file' : label}
      </FileButton>
      {fileName && (
        <div className="flex items-center gap-1.5 text-control">
          <FileText size={14} className="text-success" aria-hidden="true" />
          <span className="font-semibold text-fg">{fileName}</span>
          <Tooltip content="Remove file">
            <Button variant="ghost" size="sm" className="w-7 px-0" aria-label={`Remove ${fileName}`}
              icon={<X size={12} aria-hidden="true" />} onClick={onRemove} />
          </Tooltip>
        </div>
      )}
    </div>
  )
}

/** Headed two-column group of fields (Pre-Advice, Pre-Alert). */
export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <SectionHead>{title}</SectionHead>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">{children}</div>
    </section>
  )
}

/** Section heading that shows or hides the fields below it (House BL, Master BL). */
export function CollapsibleHead({ title, hint, collapsed, onToggle }: { title: string; hint?: string; collapsed: boolean; onToggle: () => void }) {
  return (
    <h3 className="m-0 border-b border-line-soft">
      <button type="button" aria-expanded={!collapsed} onClick={onToggle}
        className="flex w-full items-center gap-2 border-none bg-transparent px-0 pt-0 pb-2 text-left text-label">
        <span className="font-bold tracking-label text-primary uppercase">{title}</span>
        {hint && <span className="text-fg-muted">{hint}</span>}
        <ChevronDown size={14} aria-hidden="true" className={cn('ml-auto text-fg-muted transition-transform', collapsed && '-rotate-90')} />
      </button>
    </h3>
  )
}

/** Collapsible generated message. `action` (e.g. Copy) sits beside the toggle, shown while expanded. */
export function DraftPanel({ title, collapsed, onToggle, action, children }: { title: string; collapsed: boolean; onToggle: () => void; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-card border border-line-soft">
      <div className="flex items-center gap-2 bg-canvas pr-2">
        <button type="button" aria-expanded={!collapsed} onClick={onToggle}
          className="flex flex-1 items-center justify-between border-none bg-transparent px-3 py-2 text-label hover:bg-surface-hover">
          <span className="font-bold tracking-label text-primary uppercase">{title}</span>
          <ChevronDown size={14} aria-hidden="true" className={cn('text-fg-muted transition-transform', collapsed && '-rotate-90')} />
        </button>
        {!collapsed && action}
      </div>
      {!collapsed && <div className="border-t border-line-soft p-3">{children}</div>}
    </div>
  )
}

/** Who handed the item over, and what they did (plus their notes when `showNotes` is set). */
export function ContextCard({ ctx, showNotes }: { ctx: ActivityEntry; showNotes?: boolean }) {
  return (
    <div className="rounded-card border border-l-[3px] border-line-soft border-l-primary bg-surface px-4 py-3.5">
      <div className="mb-1 flex items-center gap-1.5">
        <User size={11} className="text-fg-muted" aria-hidden="true" />
        <span className="text-label font-semibold text-fg-label">
          {empName(ctx.actor_id)} ({ROLE_LABELS[ctx.actor_role]})
        </span>
      </div>
      <div className="text-control text-fg-label">{ctx.action}</div>
      {showNotes && ctx.notes && <div className="mt-1 text-label text-fg-muted italic">{ctx.notes}</div>}
    </div>
  )
}
