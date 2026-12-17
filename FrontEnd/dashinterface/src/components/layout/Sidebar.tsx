import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import {
  LayoutDashboard, MessageSquare, ListChecks, ClipboardList,
  Users, FileText, Ship, LogOut, ShieldCheck, HelpCircle,
  UserPlus, PackagePlus, MessageSquarePlus,
  ListPlus, FileSpreadsheet, Search, ShieldAlert, CreditCard,
  ArrowUpDown, Zap, Lock, Anchor, PackageCheck, AlertTriangle, Inbox, DollarSign, Calendar,
  PanelLeftClose, PanelLeftOpen, Radar,
} from 'lucide-react'
import {
  ROLE_PAGE_ACCESS, ROLE_QUICK_COMMANDS, ROLE_ACTIONS, ROLE_COLORS,
  pagePath, type PageId, type UserRole,
} from '../../types'
import { cn } from '../../lib/cn'
import { Badge, Button, Modal, Tooltip } from '../ui'
import { COLOR } from '../ui/tokens'

interface SidebarProps {
  /** The page of the current route; null on an address that is no page. */
  current: PageId | null
  activeRole: UserRole
  collapsed: boolean
  onToggleCollapse: () => void
  onSignOut: () => void
}

const NAV_ITEMS: { id: PageId; label: string; icon: typeof MessageSquare }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'chat', label: 'Command Center', icon: MessageSquare },
  { id: 'workspace', label: 'Workspace', icon: Inbox },
  { id: 'inquiry-list', label: 'Inquiry List', icon: ListChecks },
  { id: 'rfq-new', label: 'New RFQ', icon: ListChecks },
  { id: 'rate-list', label: 'Rate List', icon: DollarSign },
  { id: 'booking-list', label: 'Booking List', icon: PackageCheck },
  { id: 'quotations', label: 'Quotations', icon: FileText },
  { id: 'shipments', label: 'Shipments', icon: Ship },
  { id: 'followups', label: 'Operations', icon: ClipboardList },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'kyc', label: 'KYC Form', icon: ShieldCheck },
  { id: 'schedules', label: 'Schedules', icon: Calendar },
  { id: 'tracking', label: 'Track & Trace', icon: Radar },
]

const ROLE_NAV_VISIBLE: Partial<Record<UserRole, PageId[]>> = {
  CS: ['chat', 'workspace', 'inquiry-list', 'rfq-new', 'rate-list', 'booking-list', 'customers', 'schedules', 'tracking'],
  Sales: ['chat', 'workspace', 'inquiry-list', 'rfq-new', 'rate-list', 'customers', 'schedules', 'tracking'],
  Procurement: ['chat', 'workspace', 'inquiry-list', 'rate-list', 'booking-list', 'schedules', 'tracking'],
  Finance: ['chat', 'workspace', 'schedules', 'tracking'],
}

export default function Sidebar({ current, activeRole, collapsed, onToggleCollapse, onSignOut }: SidebarProps) {
  const [helpOpen, setHelpOpen] = useState(false)
  const accessiblePages = ROLE_PAGE_ACCESS[activeRole]
  const visibleNavItems = ROLE_NAV_VISIBLE[activeRole]
    ? NAV_ITEMS.filter(item => ROLE_NAV_VISIBLE[activeRole]!.includes(item.id))
    : NAV_ITEMS

  return (
    <>
      <nav
        aria-label="Main menu"
        className={cn(
          'flex shrink-0 flex-col border-0 border-r border-line-soft bg-surface py-4 transition-[width,padding] duration-200 print:hidden',
          collapsed ? 'w-[52px] overflow-hidden px-1.5' : 'w-[196px] overflow-y-auto px-3',
        )}
      >
        <div className={cn('mb-1 flex items-center', collapsed ? 'justify-center' : 'justify-between')}>
          {!collapsed && <div className="px-2 text-label font-bold tracking-label text-fg-muted uppercase">Menu</div>}
          <Tooltip content={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} placement="right">
            <Button
              variant="ghost"
              size="sm"
              className="w-7 px-0 text-fg-muted hover:text-fg"
              icon={collapsed ? <PanelLeftOpen size={15} aria-hidden="true" /> : <PanelLeftClose size={15} aria-hidden="true" />}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={onToggleCollapse}
            />
          </Tooltip>
        </div>

        {visibleNavItems.map(item => (
          <NavButton
            key={item.id}
            icon={item.icon}
            label={item.label}
            collapsed={collapsed}
            active={current === item.id}
            locked={!accessiblePages.includes(item.id)}
            to={pagePath(item.id)}
          />
        ))}

        <div className="mt-4 border-0 border-t border-line-soft pt-3">
          {!collapsed && <NavButton icon={HelpCircle} label="Help & Guide" collapsed={false} onClick={() => setHelpOpen(true)} />}
          <NavButton icon={LogOut} label="Sign Out" collapsed={collapsed} onClick={onSignOut} />
        </div>
      </nav>

      <Modal isOpen={helpOpen} onClose={() => setHelpOpen(false)} title="Help & Guide">
        {/* Focusable so the keyboard can scroll it: nothing inside takes focus */}
        <div
          role="region"
          aria-label="Help content"
          tabIndex={0}
          className="-mx-3 flex min-h-0 flex-col overflow-y-auto px-3 py-1 focus-visible:inset-ring-2 focus-visible:inset-ring-primary/25"
        >
          {/* ===================== SECTION 1 ===================== */}
          <HelpSection title="Navigation Menu">
            <p className="m-0 text-control leading-relaxed text-fg-label">Each page in the sidebar serves a specific purpose in your sales workflow.</p>

            <div className="flex flex-col gap-2">
              <HelpNavItem icon={<LayoutDashboard size={14} />} title="Dashboard" color={COLOR.primary}>
                High-level overview of your sales performance - KPIs, pipeline stages, conversion funnel, and top-performing accounts. Use it for a quick morning check or when reporting to management.
              </HelpNavItem>
              <HelpNavItem icon={<MessageSquare size={14} />} title="Command Center" color="#7c3aed">
                AI-powered chat assistant. Ask questions in plain English, or use the <strong>Quick Commands</strong> panel on the right to fill structured forms. The AI can create customers, log inquiries, build quotes, and manage your entire workflow.
              </HelpNavItem>
              <HelpNavItem icon={<ListChecks size={14} />} title="Inquiry List" color="#0891b2">
                All shipping inquiries in one place. Filter by status (pending/completed), SBU, or employee. Click any inquiry to see details, add follow-ups, or mark it complete.
              </HelpNavItem>
              <HelpNavItem icon={<FileText size={14} />} title="Quotations" color="#7c3aed">
                Manage freight quotations. View draft, pending approval, sent, and confirmed quotes. Each quote shows shipping lines, rates, transit times, and margin calculations.
              </HelpNavItem>
              <HelpNavItem icon={<Ship size={14} />} title="Shipments" color="#0d9488">
                Track booked shipments from origin to destination. Monitor leg-by-leg status (departed, in transit, at transshipment, delivered) and record proof of delivery.
              </HelpNavItem>
              <HelpNavItem icon={<ClipboardList size={14} />} title="Operations" color="#d97706">
                Operational task board - pending tasks, overdue items, missing documents (SI, KYC, PO, B/L), and follow-up notes. This is where day-to-day action items live.
              </HelpNavItem>
              <HelpNavItem icon={<Users size={14} />} title="Customers" color="#16a34a">
                Customer master list. View tiers (Key Account, Regular, Walk-in), payment terms, blacklist/credit-hold flags, and margin floors. Edit customer details directly.
              </HelpNavItem>
              <HelpNavItem icon={<ShieldCheck size={14} />} title="KYC Form" color="#ea580c">
                Know Your Customer form for new customer onboarding. Fill out company info, trade details, required documents, and declarations. Can be printed or emailed.
              </HelpNavItem>
            </div>
          </HelpSection>

          {/* ===================== SECTION 2 ===================== */}
          <HelpSection title="Quick Commands Reference">
            <p className="m-0 text-control leading-relaxed text-fg-label">
              Available in the <strong>Command Center</strong> on the right sidebar. Click a command to open a structured form - the AI processes your input automatically.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <HelpCmdItem icon={<UserPlus size={13} />} cmd="/new customer" color={COLOR.primary}>
                <strong>Fields:</strong> Name*, Location, Tier, Payment Terms<br />
                Registers a new customer in the system with default settings.
              </HelpCmdItem>
              <HelpCmdItem icon={<PackagePlus size={13} />} cmd="/new inquiry" color="#0891b2">
                <strong>Fields:</strong> Customer*, Request*, Origin, Destination, Channel, SBU<br />
                Logs a new shipping inquiry and links it to the customer.
              </HelpCmdItem>
              <HelpCmdItem icon={<MessageSquarePlus size={13} />} cmd="/follow up" color="#16a34a">
                <strong>Fields:</strong> Customer*, Note*, Mark Complete<br />
                Records a follow-up interaction. Optionally closes the inquiry.
              </HelpCmdItem>
              <HelpCmdItem icon={<ListPlus size={13} />} cmd="/new task" color="#d97706">
                <strong>Fields:</strong> Customer, Task*, Due Date<br />
                Creates a task or reminder for the sales team.
              </HelpCmdItem>
              <HelpCmdItem icon={<FileSpreadsheet size={13} />} cmd="/quote" color="#7c3aed">
                <strong>Fields:</strong> Customer*<br />
                Initiates a quotation for the customer's pending inquiry.
              </HelpCmdItem>
              <HelpCmdItem icon={<Search size={13} />} cmd="/lookup" color="#64748b">
                <strong>Fields:</strong> Search Query*<br />
                Searches customers, inquiries, shipments, or any records.
              </HelpCmdItem>
              <HelpCmdItem icon={<ShieldAlert size={13} />} cmd="/blacklist" color="#dc2626">
                <strong>Fields:</strong> Customer*, Action (Add/Remove)<br />
                Adds or removes a customer from the blacklist.
              </HelpCmdItem>
              <HelpCmdItem icon={<CreditCard size={13} />} cmd="/credit hold" color="#ea580c">
                <strong>Fields:</strong> Customer*, Action (Add/Remove)<br />
                Puts a customer on credit hold or clears the hold.
              </HelpCmdItem>
              <HelpCmdItem icon={<ArrowUpDown size={13} />} cmd="/change tier" color="#0d9488">
                <strong>Fields:</strong> Customer*, New Tier<br />
                Changes customer tier (Key Account, Regular, Walk-in).
              </HelpCmdItem>
              <HelpCmdItem icon={<Zap size={13} />} cmd="/complete" color="#15803d">
                <strong>Fields:</strong> Customer*, Note<br />
                Marks the customer's pending inquiry as complete.
              </HelpCmdItem>
              <HelpCmdItem icon={<Anchor size={13} />} cmd="/new booking" color="#0d9488">
                <strong>Fields:</strong> Customer*, Quote ID*, Shipping Line, Container Type, Qty, Urgent<br />
                Creates a booking from a confirmed quotation. If urgent, skips Procurement.
              </HelpCmdItem>
              <HelpCmdItem icon={<Ship size={13} />} cmd="/confirm booking" color="#d97706">
                <strong>Fields:</strong> Booking ID*, Vessel Name, Voyage Number<br />
                Procurement confirms liner space and vessel allocation for a booking.
              </HelpCmdItem>
              <HelpCmdItem icon={<PackageCheck size={13} />} cmd="/release booking" color="#16a34a">
                <strong>Fields:</strong> Booking ID*, Note<br />
                CS releases container/collection instructions to the customer.
              </HelpCmdItem>
            </div>
            <p className="m-0 text-label text-fg-muted italic">* = required field</p>
          </HelpSection>

          {/* ===================== SECTION 3 ===================== */}
          <HelpSection title="Inquiry Process Guide">
            <p className="m-0 text-control leading-relaxed text-fg-label">
              Step-by-step instructions for handling shipping inquiries - from first contact to confirmed booking.
            </p>

            {/* --- New Customer Flow --- */}
            <HelpFlow badge={<Badge tone="info" className="tracking-label uppercase">New Customer</Badge>} title="When a new customer contacts you for the first time">
              <HelpStep num={1} title="Register the customer">
                Go to <strong>Command Center</strong> and click <HelpCode>/new customer</HelpCode>. Fill in the company name, location, tier (usually "Walk-in" or "Regular" for new customers), and payment terms ("Pay Upfront" for new customers).
              </HelpStep>
              <HelpStep num={2} title="Send KYC form">
                Navigate to the <strong>KYC Form</strong> page. Fill in the customer's details, then use the <strong>Send KYC</strong> button to email it to them. The customer's KYC status will update to "Pending".
              </HelpStep>
              <HelpStep num={3} title="Log the inquiry">
                In the <strong>Command Center</strong>, click <HelpCode>/new inquiry</HelpCode>. Select the customer, enter what they need (e.g. "12 reefer containers"), the origin and destination ports, communication channel, and SBU.
              </HelpStep>
              <HelpStep num={4} title="Check rates &amp; build quotation">
                Use <HelpCode>/quote</HelpCode> with the customer name. The AI will look up available rates from AMS and help you build a quotation with margin calculations. If rates aren't available, a rate request goes to Procurement.
              </HelpStep>
              <HelpStep num={5} title="Send quotation &amp; follow up">
                Once the quote is approved, send it from the <strong>Quotations</strong> page. Log follow-ups using <HelpCode>/follow up</HelpCode> as you communicate with the customer.
              </HelpStep>
              <HelpStep num={6} title="Confirm booking &amp; close inquiry">
                When the customer confirms, use <HelpCode>/complete</HelpCode> to mark the inquiry as done. The shipment will appear in the <strong>Shipments</strong> page for tracking.
              </HelpStep>
            </HelpFlow>

            {/* --- Existing Customer Flow --- */}
            <HelpFlow badge={<Badge tone="success" className="tracking-label uppercase">Existing Customer</Badge>} title="When an existing customer sends a new inquiry">
              <HelpStep num={1} title="Log the inquiry">
                Go to <strong>Command Center</strong> and click <HelpCode>/new inquiry</HelpCode>. Start typing the customer name - it will autocomplete from existing records. Enter the request details, ports, channel, and SBU.
              </HelpStep>
              <HelpStep num={2} title="Check customer status">
                The AI will automatically flag if the customer is <span className="text-danger">blacklisted</span> or on <span className="text-orange-fg">credit hold</span>. If flagged, resolve the issue before proceeding - use <HelpCode>/blacklist</HelpCode> or <HelpCode>/credit hold</HelpCode> to update flags.
              </HelpStep>
              <HelpStep num={3} title="Build quotation">
                Use <HelpCode>/quote</HelpCode>. For Key Account customers, contracted rates from AMS are typically available. For Regular customers, the AI will find the best available spot or NAC rates. Margin is checked against the customer's minimum margin floor.
              </HelpStep>
              <HelpStep num={4} title="Send quote &amp; track">
                Send the quotation from the <strong>Quotations</strong> page. Use <HelpCode>/new task</HelpCode> to set a reminder for follow-up. Log all interactions with <HelpCode>/follow up</HelpCode>.
              </HelpStep>
              <HelpStep num={5} title="Close the loop">
                Once confirmed, use <HelpCode>/complete</HelpCode> to mark the inquiry done. The booking moves to <strong>Shipments</strong> for tracking through to delivery and POD.
              </HelpStep>
            </HelpFlow>

            {/* --- Booking Process Flow --- */}
            <HelpFlow badge={<Badge className="border-accent bg-accent tracking-label text-white uppercase">Post-Quotation</Badge>} title="Booking Process - After customer accepts a quotation">
              <HelpStep num={1} title="CS creates a booking">
                In the <strong>Command Center</strong>, click <HelpCode>/new booking</HelpCode>. Select the customer, enter the confirmed quote ID, shipping line, container type, and quantity. The booking starts at <strong>"Pending Liner"</strong> status.
              </HelpStep>
              <HelpStep num={2} title="Procurement confirms with liner">
                Procurement contacts the shipping line, confirms vessel space, then uses <HelpCode>/confirm booking</HelpCode> with the booking ID, vessel name, and voyage number. Status advances to <strong>"Liner Confirmed"</strong>.
              </HelpStep>
              <HelpStep num={3} title="CS releases to customer">
                CS uses <HelpCode>/release booking</HelpCode> to send container collection instructions to the customer. Status advances to <strong>"Released"</strong>. The shipment then appears in the <strong>Shipments</strong> page for tracking.
              </HelpStep>
            </HelpFlow>

            {/* --- Urgent Booking Flow --- */}
            <HelpFlow badge={<Badge className="border-danger bg-danger tracking-label text-white uppercase">Urgent Bypass</Badge>} urgent title="When a booking is time-critical or a spot rate is available">
              <HelpStep num={1} title="CS books directly with liner">
                In <HelpCode>/new booking</HelpCode>, check the <strong>"Urgent"</strong> checkbox. The booking skips "Pending Liner" and starts at <strong>"Liner Confirmed"</strong> directly. Procurement is <em>not</em> notified automatically.
              </HelpStep>
              <HelpStep num={2} title="Inform Procurement">
                CS must notify Procurement about the urgent booking. The <strong>Shipments</strong> page will show an <span className="font-bold text-danger"><AlertTriangle size={11} aria-hidden="true" className="-mb-0.5 inline align-baseline" /> URGENT</span> flag and a "Procurement not notified" warning until this is done.
              </HelpStep>
              <HelpStep num={3} title="CS releases to customer">
                Same as normal flow - use <HelpCode>/release booking</HelpCode> to send instructions.
              </HelpStep>
            </HelpFlow>

            {/* --- Tips --- */}
            <div className="rounded-card border border-warning-line bg-warning-bg px-4 py-3">
              <div className="mb-2 text-label font-bold tracking-label text-warning uppercase">Tips</div>
              <ul className="m-0 flex list-disc flex-col gap-1.5 pl-4 text-control leading-relaxed text-fg-label marker:text-warning">
                <li>You can always type free-form questions in the Command Center chat - the AI understands natural language too.</li>
                <li>Use <HelpCode>/lookup</HelpCode> to quickly find any customer, inquiry ID, or shipment.</li>
                <li>The <strong>Operations</strong> page shows overdue tasks and missing documents - check it daily.</li>
                <li>Quotations below the customer's minimum margin floor will be routed for SBU head approval automatically.</li>
                <li>Urgent bookings bypass Procurement but <strong>must</strong> be reported - check the Shipments page for unnotified bookings.</li>
                <li>The <strong>Bookings Pipeline</strong> on the Shipments page shows the real-time status of all bookings with a workflow progress bar.</li>
              </ul>
            </div>
          </HelpSection>

          {/* ===================== SECTION 4 ===================== */}
          <HelpSection title="Roles &amp; Permissions">
            <p className="m-0 text-control leading-relaxed text-fg-label">
              Each team member is assigned a role that determines which pages they can access, which quick commands they can use, and what actions they can perform. Use the role switcher in the top bar to preview different roles.
            </p>

            <div className="flex flex-col gap-3">
              <HelpRoleCard role="CS" name="Customer Service (CS)">Front-line team handling customer communication, inquiries, and bookings.</HelpRoleCard>

              <HelpRoleCard role="Sales" name="Sales">Manages quotations, pricing, and customer relationships. Drives revenue targets.</HelpRoleCard>

              <HelpRoleCard role="Procurement" name="Procurement">Handles shipping line negotiations, rate sourcing, and booking confirmations with liners.</HelpRoleCard>

              <HelpRoleCard role="Finance" name="Finance">Manages credit approvals, customer flags (blacklist/credit hold), KYC verification, and tier changes.</HelpRoleCard>

              <HelpRoleCard role="Admin" name="Admin">Full access to all pages, commands, and actions. Use for testing or system administration.</HelpRoleCard>
            </div>
          </HelpSection>
        </div>
      </Modal>
    </>
  )
}

/* ---- Navigation item ---- */

interface NavButtonProps {
  icon: typeof MessageSquare
  label: string
  collapsed: boolean
  active?: boolean
  /** Not available to the role: stays focusable so its explanation can be reached, but does nothing. */
  locked?: boolean
  /** A page: the item is a link to it, unless locked. */
  to?: string
  onClick?: () => void
}

function NavButton({ icon: Icon, label, collapsed, active, locked, to, onClick }: NavButtonProps) {
  const restriction = 'Restricted - requires different role'
  const className = cn(
    'mb-0.5 flex w-full items-center rounded-control border border-transparent bg-transparent py-2 text-left font-sans text-control leading-normal font-medium text-fg-muted transition-colors select-none focus-visible:border-primary',
    collapsed ? 'justify-center px-0' : 'gap-2 px-2.5',
    active && 'bg-primary-subtle text-primary',
    !active && !locked && 'hover:bg-surface-hover hover:text-fg',
  )
  const content = (
    <>
      <span className={cn('flex size-4 shrink-0 items-center justify-center', locked && 'opacity-35')}><Icon size={15} aria-hidden="true" /></span>
      {!collapsed && <span className={cn(locked && 'opacity-35')}>{label}</span>}
      {!collapsed && locked && <Lock size={10} aria-hidden="true" className="ml-auto opacity-35" />}
    </>
  )
  const button = to && !locked ? (
    <Link to={to} aria-label={collapsed ? label : undefined} aria-current={active ? 'page' : undefined} className={className}>
      {content}
    </Link>
  ) : (
    <button
      type="button"
      aria-label={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
      aria-disabled={locked || undefined}
      className={className}
      onClick={locked ? undefined : onClick}
    >
      {content}
    </button>
  )
  if (!collapsed && !locked) return button
  const tooltip = !locked ? label : collapsed ? `${label}: ${restriction}` : restriction
  return <Tooltip content={tooltip} placement="right">{button}</Tooltip>
}

/* ---- Sub-components for help content ---- */

function HelpSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-0 border-b border-line-soft py-5 first:pt-0 last:border-b-0 last:pb-0">
      <h3 className="m-0 text-control font-bold tracking-label text-primary uppercase">{title}</h3>
      {children}
    </section>
  )
}

function HelpNavItem({ icon, title, color, children }: { icon: ReactNode; title: string; color: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-card border border-line-soft bg-canvas px-3 py-2.5">
      <div aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-control" style={{ color, background: color + '12' }}>{icon}</div>
      <div>
        <div className="mb-0.5 text-control font-bold text-fg">{title}</div>
        <div className="text-control text-fg-label">{children}</div>
      </div>
    </div>
  )
}

function HelpCmdItem({ icon, cmd, color, children }: { icon: ReactNode; cmd: string; color: string; children: ReactNode }) {
  return (
    <div className="rounded-card border border-line-soft bg-canvas px-3 py-2.5">
      <div className="mb-1.5 flex items-center gap-1.5">
        <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center" style={{ color }}>{icon}</span>
        <code className="rounded-control bg-primary-subtle px-1.5 font-mono text-control font-bold text-fg">{cmd}</code>
      </div>
      <div className="text-label text-fg-label [&_strong]:tracking-label [&_strong]:text-fg-muted [&_strong]:uppercase">{children}</div>
    </div>
  )
}

function HelpFlow({ badge, title, urgent, children }: { badge: ReactNode; title: string; urgent?: boolean; children: ReactNode }) {
  return (
    <div className={cn('rounded-card border bg-canvas p-4', urgent ? 'border-danger-line' : 'border-line-soft')}>
      {badge}
      <h4 className="m-0 mt-2 mb-3 text-control font-bold text-fg">{title}</h4>
      <ol className="m-0 flex list-none flex-col p-0">{children}</ol>
    </div>
  )
}

function HelpStep({ num, title, children }: { num: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3 border-0 border-b border-line-soft py-2.5 first:pt-0 last:border-b-0 last:pb-0">
      <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-label font-extrabold text-white">{num}</div>
      <div className="flex-1">
        <strong className="mb-0.5 block text-control font-bold text-fg">{title}</strong>
        <p className="m-0 text-control leading-relaxed text-fg-label">{children}</p>
      </div>
    </li>
  )
}

function HelpCode({ children }: { children: ReactNode }) {
  return <code className="rounded-control bg-primary-subtle px-1 font-mono text-label font-semibold whitespace-nowrap text-primary">{children}</code>
}

function HelpRoleCard({ role, name, children }: { role: UserRole; name: string; children: ReactNode }) {
  return (
    <div className="rounded-card border border-line-soft bg-surface px-4 py-3">
      <div className="mb-1 flex items-center gap-2">
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: ROLE_COLORS[role] }} />
        <span className="text-control font-bold text-fg">{name}</span>
      </div>
      <div className="mb-2.5 text-control text-fg-label">{children}</div>
      <HelpRoleTags label="Pages" tags={ROLE_PAGE_ACCESS[role]} className="bg-disabled font-medium text-fg-label" />
      <HelpRoleTags label="Quick Commands" tags={ROLE_QUICK_COMMANDS[role].map(c => `/${c.replace(/-/g, ' ')}`)} className="bg-primary-subtle font-mono font-semibold text-primary" />
      <HelpRoleTags label="Key Actions" tags={ROLE_ACTIONS[role]} className="bg-accent/10 font-mono font-medium text-accent" />
    </div>
  )
}

function HelpRoleTags({ label, tags, className }: { label: string; tags: string[]; className: string }) {
  return (
    <div className="mb-2 last:mb-0">
      <div className="mb-1 text-label font-bold tracking-label text-fg-muted uppercase">{label}</div>
      <div className="flex flex-wrap gap-1">
        {tags.map(tag => <span key={tag} className={cn('rounded-control px-1.5 py-0.5 text-label', className)}>{tag}</span>)}
      </div>
    </div>
  )
}
