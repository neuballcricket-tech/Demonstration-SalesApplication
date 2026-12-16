import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Send, Sparkles, User as UserIcon, Wifi, WifiOff,
  UserPlus, PackagePlus, MessageSquarePlus, ListPlus,
  FileSpreadsheet, Search, X, ChevronRight, Lock, Plus,
  ShieldAlert, CreditCard, ArrowUpDown, Zap,
  Anchor, Ship, PackageCheck,
} from 'lucide-react'
import { usePersistentState } from '../../hooks'
import TagInput from '../shared/TagInput'
import {
  nowStamp, SBUS, ROLE_QUICK_COMMANDS, ROLE_LABELS, ROLE_COLORS,
  INQUIRY_PRIORITIES, CONTAINER_TYPES, CUSTOMER_TYPES,
  findDuplicateCustomers, emptyContainerLine,
  type Inquiry, type Customer, type SBU, type CustomerTier, type PaymentTerms, type DeliveryType,
  type InquiryPriority, type ContainerType, type CustomerType,
  type LinerRecord, type ContainerLine,
  linerDisplay,
} from '../../types'
import type { HsCodeRecord } from '../../api'
import { useRole } from '../../RoleContext'
import { useWebSocket } from '../../useWebSocket'
import { COLOR } from '../ui/tokens'
import {
  Button, Checkbox, ComboBox, DatePicker, Field, Input, NumberInput, Select, Textarea, Tooltip, uniqueItems,
  type ComboBoxItem, type FieldControlProps, type Option,
} from '../ui'
import { cn } from '../../lib/cn'

/* ------------------------------------------------------------------ */
/*  Quick-command definitions                                          */
/* ------------------------------------------------------------------ */
interface QuickCommand {
  id: string
  label: string
  icon: React.ReactNode
  color: string
  description: string
}

const QUICK_COMMANDS: QuickCommand[] = [
  { id: 'new-customer',   label: '/new customer',     icon: <UserPlus size={14} />,         color: COLOR.primary, description: 'Register a new customer' },
  { id: 'new-inquiry',    label: '/new inquiry',      icon: <PackagePlus size={14} />,      color: '#0891b2', description: 'Log a shipping inquiry' },
  { id: 'follow-up',      label: '/follow up',        icon: <MessageSquarePlus size={14} />,color: '#16a34a', description: 'Log a follow-up note' },
  { id: 'new-task',       label: '/new task',         icon: <ListPlus size={14} />,         color: '#d97706', description: 'Create a task or reminder' },
  { id: 'quote',          label: '/quote',            icon: <FileSpreadsheet size={14} />,  color: '#7c3aed', description: 'Request a quotation' },
  { id: 'lookup',         label: '/lookup',           icon: <Search size={14} />,           color: '#64748b', description: 'Look up customer or inquiry' },
  { id: 'blacklist',      label: '/blacklist',        icon: <ShieldAlert size={14} />,      color: '#dc2626', description: 'Toggle customer blacklist' },
  { id: 'credit-hold',    label: '/credit hold',      icon: <CreditCard size={14} />,       color: '#ea580c', description: 'Toggle credit hold' },
  { id: 'change-tier',    label: '/change tier',      icon: <ArrowUpDown size={14} />,      color: '#0d9488', description: 'Update customer tier' },
  { id: 'complete',       label: '/complete',         icon: <Zap size={14} />,              color: '#15803d', description: 'Mark inquiry complete' },
  { id: 'new-booking',    label: '/new booking',      icon: <Anchor size={14} />,           color: '#0d9488', description: 'Create booking from confirmed quote' },
  { id: 'confirm-booking',label: '/confirm booking',  icon: <Ship size={14} />,             color: '#d97706', description: 'Confirm liner space (Procurement)' },
  { id: 'release-booking',label: '/release booking',  icon: <PackageCheck size={14} />,     color: '#16a34a', description: 'Release container to customer' },
]

/* ------------------------------------------------------------------ */
/*  Form options and layout                                            */
/* ------------------------------------------------------------------ */
const opts = (values: readonly string[]): Option[] => values.map(v => ({ value: v, label: v }))
const PRIORITY_OPTIONS = opts(INQUIRY_PRIORITIES)
const INQUIRY_CHANNEL_OPTIONS = opts(['Email', 'WhatsApp', 'Phone'])
const SBU_OPTIONS = opts(SBUS)
const DELIVERY_OPTIONS: Option[] = [
  { value: 'port-to-port', label: 'Port to Port' },
  { value: 'door-to-door', label: 'Door to Door' },
  { value: 'port-to-door', label: 'Port to Door' },
  { value: 'door-to-port', label: 'Door to Port' },
]
const CONTAINER_OPTIONS = opts(CONTAINER_TYPES)
const FCL_OPTIONS = opts(['FCL', 'LCL'])
const CUSTOMER_TYPE_OPTIONS = opts(CUSTOMER_TYPES)
const CONTACT_CHANNEL_OPTIONS: Option[] = [{ value: '', label: '- None -' }, ...opts(['Email', 'WhatsApp', 'WeChat'])]
const TIER_OPTIONS = opts(['Key Account', 'Regular', 'Walk-in'])
const PAYMENT_OPTIONS = opts(['Pay Upfront', '30-Day Credit', '60-Day Credit'])
const BLACKLIST_ACTION_OPTIONS: Option[] = [{ value: 'add', label: 'Add to Blacklist' }, { value: 'remove', label: 'Remove from Blacklist' }]
const CREDIT_HOLD_ACTION_OPTIONS: Option[] = [{ value: 'add', label: 'Put on Credit Hold' }, { value: 'remove', label: 'Clear Credit Hold' }]

// Two fields side by side
const ROW = 'grid grid-cols-2 gap-x-4 gap-y-3'

/* ------------------------------------------------------------------ */
/*  Form state types                                                   */
/* ------------------------------------------------------------------ */
interface NewCustomerForm { name: string; location: string; tier: CustomerTier; payment: PaymentTerms; customerType: CustomerType; contactPerson: string; contactChannel: 'Email' | 'WhatsApp' | 'WeChat' | ''; contactChannelValue: string }
interface NewInquiryForm  { customer: string; request: string; origin: string; channel: 'WhatsApp' | 'Email' | 'Phone'; sbu: SBU; deliveryType: DeliveryType; priority: InquiryPriority; contactPerson: string; contactChannelId: string; preferredLiners: string[]; remark: string; containers: ContainerLine[] }
interface FollowUpForm    { customer: string; note: string; markComplete: boolean }
interface NewTaskForm     { customer: string; task: string; dueDate: string }
interface QuoteForm       { customer: string }
interface LookupForm      { query: string }
interface BlacklistForm   { customer: string; action: 'add' | 'remove' }
interface CreditHoldForm  { customer: string; action: 'add' | 'remove' }
interface ChangeTierForm  { customer: string; tier: CustomerTier }
interface CompleteForm    { customer: string; note: string }
interface NewBookingForm     { customer: string; quoteId: string; shippingLine: string; containerType: string; quantity: string; isUrgent: boolean }
interface ConfirmBookingForm { bookingId: string; vesselName: string; voyageNumber: string }
interface ReleaseBookingForm { bookingId: string; note: string }

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */
interface ChatAssistantProps {
  inquiries: Inquiry[]
  customers: Customer[]
  linerList: LinerRecord[]
  hsCodes?: HsCodeRecord[]
  onRefreshData?: () => void
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  ts: string
  variant?: 'danger' | 'warning'
}

export default function ChatAssistant({
  customers,
  linerList,
  hsCodes = [],
  onRefreshData,
}: ChatAssistantProps) {
  const { activeEmployee, activeRole } = useRole()
  const allowedCommands = ROLE_QUICK_COMMANDS[activeRole]
  const roleColor = ROLE_COLORS[activeRole]

  const [messages, setMessages] = usePersistentState<ChatMessage[]>('chat-messages', [{
    id: 'sys-1',
    role: 'assistant',
    ts: nowStamp(),
    content:
      "Hi - I'm an AI assistant for ABC Logistics. I can help you look up customers, inquiries, quotations, rates, and shipments. " +
      "I can also create records, update statuses, and help manage your sales workflow.\n\nAsk me anything, or use the quick commands on the right!",
  }])
  const [draft, setDraft] = useState('')
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const composerRef = useRef<HTMLTextAreaElement | null>(null)
  const { connected: aiConnected, waiting: aiWaiting, sendMessage: aiSend } = useWebSocket()

  // Active quick-command form
  const [activeCmd, setActiveCmd] = useState<string | null>(null)

  // Form states
  const [custForm, setCustForm]           = useState<NewCustomerForm>({ name: '', location: '', tier: 'Regular', payment: 'Pay Upfront', customerType: 'Shipper', contactPerson: '', contactChannel: '', contactChannelValue: '' })
  const defaultInqForm: NewInquiryForm = { customer: '', request: '', origin: '', channel: 'Email', sbu: 'Ocean Exports', deliveryType: 'port-to-port', priority: 'Medium', contactPerson: '', contactChannelId: '', preferredLiners: [], remark: '', containers: [emptyContainerLine()] }
  const [inqForm, setInqForm]             = useState<NewInquiryForm>(defaultInqForm)
  const [fuForm, setFuForm]               = useState<FollowUpForm>({ customer: '', note: '', markComplete: false })
  const [taskForm, setTaskForm]           = useState<NewTaskForm>({ customer: '', task: '', dueDate: '' })
  const [quoteForm, setQuoteForm]         = useState<QuoteForm>({ customer: '' })
  const [lookupForm, setLookupForm]       = useState<LookupForm>({ query: '' })
  const [blForm, setBlForm]               = useState<BlacklistForm>({ customer: '', action: 'add' })
  const [chForm, setChForm]               = useState<CreditHoldForm>({ customer: '', action: 'add' })
  const [tierForm, setTierForm]           = useState<ChangeTierForm>({ customer: '', tier: 'Regular' })
  const [completeForm, setCompleteForm]   = useState<CompleteForm>({ customer: '', note: '' })
  const [bookingForm, setBookingForm]     = useState<NewBookingForm>({ customer: '', quoteId: '', shippingLine: '', containerType: "20'GP", quantity: '1', isUrgent: false })
  const [confirmBkgForm, setConfirmBkgForm] = useState<ConfirmBookingForm>({ bookingId: '', vesselName: '', voyageNumber: '' })
  const [releaseBkgForm, setReleaseBkgForm] = useState<ReleaseBookingForm>({ bookingId: '', note: '' })

  const customerItems = useMemo(() => uniqueItems(customers.map(c => ({ value: c.name }))), [customers])
  const commodityItems: ComboBoxItem[] = useMemo(() => hsCodes.map(r => ({ value: r.description, label: r.description, description: r.hscode })), [hsCodes])
  const formatLinerLabel = (name: string) => {
    const l = linerList.find(x => x.name === name)
    return l ? linerDisplay(l) : name
  }

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  const pushUser = (content: string) => {
    setMessages(prev => [...prev, {
      id: `m-${prev.length}-${Date.now()}`,
      role: 'user',
      content,
      ts: nowStamp(),
    }])
  }

  // ------- Send handler - all messages go through WebSocket -------
  const send = (text?: string) => {
    const message = (text ?? draft).trim()
    if (!message) return
    pushUser(message)
    setDraft('')

    if (!aiConnected) {
      setMessages(prev => [...prev, {
        id: `m-err-${Date.now()}`,
        role: 'assistant',
        content: 'AI assistant is offline. Please make sure the backend server is running.',
        ts: nowStamp(),
        variant: 'danger',
      }])
      return
    }

    // Show "Thinking..." then replace with AI response
    const thinkingId = `m-thinking-${Date.now()}`
    setMessages(prev => [...prev, {
      id: thinkingId,
      role: 'assistant',
      content: 'Thinking...',
      ts: nowStamp(),
    }])

    // Prepend role context so the AI knows who is acting
    const rolePrefix = `[ROLE: ${ROLE_LABELS[activeRole]} | User: ${activeEmployee.name}] `
    aiSend(rolePrefix + message)
      .then(aiResponse => {
        setMessages(prev => prev.map(m =>
          m.id === thinkingId
            ? { ...m, content: aiResponse, ts: nowStamp() }
            : m,
        ))
        // AI tools may have mutated data - re-sync dashboard
        onRefreshData?.()
      })
      .catch(() => {
        setMessages(prev => prev.map(m =>
          m.id === thinkingId
            ? { ...m, content: "The AI assistant didn't respond. Please try again.", variant: 'danger' as const }
            : m,
        ))
      })
  }

  const onKeyDown: React.KeyboardEventHandler<HTMLTextAreaElement> = e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  // ------- Quick-command form handlers -------
  const openCommand = (id: string) => {
    setActiveCmd(id)
    // Reset forms when opening
    setCustForm({ name: '', location: '', tier: 'Regular', payment: 'Pay Upfront', customerType: 'Shipper', contactPerson: '', contactChannel: '', contactChannelValue: '' })
    setInqForm({ ...defaultInqForm, containers: [emptyContainerLine()] })
    setFuForm({ customer: '', note: '', markComplete: false })
    setTaskForm({ customer: '', task: '', dueDate: '' })
    setQuoteForm({ customer: '' })
    setLookupForm({ query: '' })
    setBlForm({ customer: '', action: 'add' })
    setChForm({ customer: '', action: 'add' })
    setTierForm({ customer: '', tier: 'Regular' })
    setCompleteForm({ customer: '', note: '' })
    setBookingForm({ customer: '', quoteId: '', shippingLine: '', containerType: "20'GP", quantity: '1', isUrgent: false })
    setConfirmBkgForm({ bookingId: '', vesselName: '', voyageNumber: '' })
    setReleaseBkgForm({ bookingId: '', note: '' })
  }

  // The form unmounts, so keyboard focus goes back to the composer
  const closeCommand = () => {
    setActiveCmd(null)
    composerRef.current?.focus()
  }

  const submitForm = () => {
    let message = ''
    switch (activeCmd) {
      case 'new-customer':
        if (!custForm.name.trim()) return
        message = `[CMD /new customer] name=${custForm.name} | location=${custForm.location || 'Colombo, Sri Lanka'} | tier=${custForm.tier} | payment_terms=${custForm.payment} | customer_type=${custForm.customerType} | contact_person=${custForm.contactPerson || ''} | contact_channel=${custForm.contactChannel || ''} | contact_channel_value=${custForm.contactChannelValue || ''}`
        break
      case 'new-inquiry': {
        if (!inqForm.customer.trim() || !inqForm.request.trim()) return
        const containersStr = inqForm.containers.map((c, i) => `container_${i + 1}=[type=${c.containerType}, qty=${c.quantity}, weight=${c.weight || ''}, commodity_type=${c.commodityType}, commodity_name=${c.commodityName || ''}, destination=${c.destination || 'TBD'}, fcl_lcl=${c.isFcl ? 'FCL' : 'LCL'}, zip_code=${c.zipCode || ''}, door_agents=${c.doorAgents.join(';') || ''}, free_time=${c.freeTime || ''}, internal_reference=${c.internal_reference || ''}]`).join(' | ')
        message = `[CMD /new inquiry] customer=${inqForm.customer} | request=${inqForm.request} | origin=${inqForm.origin || 'TBD'} | channel=${inqForm.channel} | sbu=${inqForm.sbu} | delivery_type=${inqForm.deliveryType} | priority=${inqForm.priority} | contact_person=${inqForm.contactPerson || ''} | contact_channel_id=${inqForm.contactChannelId || ''} | preferred_liners=${inqForm.preferredLiners.join(';') || ''} | remark=${inqForm.remark || ''} | ${containersStr}`
        break
      }
      case 'follow-up':
        if (!fuForm.customer.trim() || !fuForm.note.trim()) return
        message = `[CMD /follow up] customer=${fuForm.customer} | note=${fuForm.note} | mark_complete=${fuForm.markComplete}`
        break
      case 'new-task':
        if (!taskForm.task.trim()) return
        message = `[CMD /new task] customer=${taskForm.customer || ''} | task=${taskForm.task} | due_date=${taskForm.dueDate || ''}`
        break
      case 'quote':
        if (!quoteForm.customer.trim()) return
        message = `[CMD /quote] customer=${quoteForm.customer}`
        break
      case 'lookup':
        if (!lookupForm.query.trim()) return
        message = `[CMD /lookup] query=${lookupForm.query}`
        break
      case 'blacklist':
        if (!blForm.customer.trim()) return
        message = `[CMD /blacklist] customer=${blForm.customer} | action=${blForm.action}`
        break
      case 'credit-hold':
        if (!chForm.customer.trim()) return
        message = `[CMD /credit hold] customer=${chForm.customer} | action=${chForm.action}`
        break
      case 'change-tier':
        if (!tierForm.customer.trim()) return
        message = `[CMD /change tier] customer=${tierForm.customer} | tier=${tierForm.tier}`
        break
      case 'complete':
        if (!completeForm.customer.trim()) return
        message = `[CMD /complete] customer=${completeForm.customer} | note=${completeForm.note || ''}`
        break
      case 'new-booking':
        if (!bookingForm.customer.trim() || !bookingForm.quoteId.trim()) return
        message = `[CMD /new booking] customer=${bookingForm.customer} | quote_id=${bookingForm.quoteId} | shipping_line=${bookingForm.shippingLine || ''} | container_type=${bookingForm.containerType || "20'GP"} | quantity=${bookingForm.quantity || '1'} | is_urgent=${bookingForm.isUrgent}`
        break
      case 'confirm-booking':
        if (!confirmBkgForm.bookingId.trim()) return
        message = `[CMD /confirm booking] booking_id=${confirmBkgForm.bookingId} | vessel_name=${confirmBkgForm.vesselName || ''} | voyage_number=${confirmBkgForm.voyageNumber || ''}`
        break
      case 'release-booking':
        if (!releaseBkgForm.bookingId.trim()) return
        message = `[CMD /release booking] booking_id=${releaseBkgForm.bookingId} | note=${releaseBkgForm.note || ''}`
        break
      default:
        return
    }
    send(message)
    closeCommand()
  }

  // ------- Render active form -------
  const updateContainer = (idx: number, patch: Partial<ContainerLine>) =>
    setInqForm(p => ({ ...p, containers: p.containers.map((cc, i) => i === idx ? { ...cc, ...patch } : cc) }))

  // Customer picker shared by most commands: free text, suggestions from the customer list
  const customerCombo = (value: string, onChange: (v: string) => void) => (ids: FieldControlProps) => (
    <ComboBox {...ids} value={value} onChange={onChange} items={customerItems} placeholder="Select or type customer name" autoFocus />
  )

  const renderForm = () => {
    if (!activeCmd) return null
    const cmd = QUICK_COMMANDS.find(c => c.id === activeCmd)
    if (!cmd) return null

    return (
      <section aria-label={`${cmd.label} form`} className="border-0 border-t border-line-soft bg-surface">
        <div className="flex items-center justify-between border-0 border-b border-line-soft px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-card" style={{ color: cmd.color, background: cmd.color + '12' }}>{cmd.icon}</span>
            <h3 className="m-0 font-mono text-control font-bold text-fg">{cmd.label}</h3>
          </div>
          <Tooltip content="Close">
            <Button size="sm" className="w-7 px-0" icon={<X size={14} aria-hidden="true" />} aria-label="Close form" onClick={closeCommand} />
          </Tooltip>
        </div>
        <div className={cn('flex flex-col gap-3 overflow-y-auto p-4', activeCmd === 'new-inquiry' ? 'max-h-[500px]' : 'max-h-[280px]')}>
          {activeCmd === 'new-inquiry' && (
            <>
              <Field label="Customer Name" required>
                {customerCombo(inqForm.customer, v => setInqForm(p => ({ ...p, customer: v })))}
              </Field>
              <Field label="Contact Person">
                {ids => <Input {...ids} placeholder="Name of the person making the inquiry" value={inqForm.contactPerson} onChange={e => setInqForm(p => ({ ...p, contactPerson: e.target.value }))} />}
              </Field>
              <Field label="Request / Description" required>
                {ids => <Input {...ids} placeholder="e.g. 2x 40 HC Colombo to Hamburg - garments" value={inqForm.request} onChange={e => setInqForm(p => ({ ...p, request: e.target.value }))} />}
              </Field>
              <div className={ROW}>
                <Field label="Origin">
                  {ids => <Input {...ids} placeholder="e.g. Colombo/Sri Lanka" value={inqForm.origin} onChange={e => setInqForm(p => ({ ...p, origin: e.target.value }))} />}
                </Field>
                <Field label="Priority">
                  {ids => <Select {...ids} value={inqForm.priority} onChange={v => setInqForm(p => ({ ...p, priority: v as InquiryPriority }))} options={PRIORITY_OPTIONS} />}
                </Field>
              </div>
              <div className={ROW}>
                <Field label="Channel">
                  {ids => <Select {...ids} value={inqForm.channel} onChange={v => { setInqForm(p => ({ ...p, channel: v as 'WhatsApp' | 'Email' | 'Phone', contactChannelId: '' })) }} options={INQUIRY_CHANNEL_OPTIONS} />}
                </Field>
                <Field label={inqForm.channel === 'Email' ? 'Email Address' : inqForm.channel === 'WhatsApp' ? 'WhatsApp Number' : 'Phone Number'}>
                  {ids => <Input {...ids} type={inqForm.channel === 'Email' ? 'email' : 'tel'} value={inqForm.contactChannelId} onChange={e => setInqForm(p => ({ ...p, contactChannelId: e.target.value }))} placeholder={inqForm.channel === 'Email' ? 'e.g. john@acme.com' : inqForm.channel === 'WhatsApp' ? 'e.g. +94 77 123 4567' : 'e.g. +94 11 234 5678'} />}
                </Field>
              </div>
              <div className={ROW}>
                <Field label="SBU">
                  {ids => <Select {...ids} value={inqForm.sbu} onChange={v => setInqForm(p => ({ ...p, sbu: v as SBU }))} options={SBU_OPTIONS} />}
                </Field>
                <Field label="Delivery Type">
                  {ids => <Select {...ids} value={inqForm.deliveryType} onChange={v => setInqForm(p => ({ ...p, deliveryType: v as DeliveryType }))} options={DELIVERY_OPTIONS} />}
                </Field>
              </div>
              <div className={ROW}>
                <Field label="Preferred Liners">
                  {ids => (
                    <TagInput
                      id={ids.id}
                      aria-labelledby={ids['aria-labelledby']}
                      values={inqForm.preferredLiners}
                      onChange={preferredLiners => setInqForm(p => ({ ...p, preferredLiners }))}
                      suggestions={linerList.map(l => l.name)}
                      placeholder="Type to add liners..."
                      formatLabel={formatLinerLabel}
                    />
                  )}
                </Field>
                <Field label="Remarks">
                  {ids => <Input {...ids} value={inqForm.remark} onChange={e => setInqForm(p => ({ ...p, remark: e.target.value }))} placeholder="Any special instructions or notes" />}
                </Field>
              </div>

              {/* Containers */}
              <div className="flex flex-col gap-2 border-0 border-t border-line-soft pt-3">
                <div className="text-control font-bold text-fg">Containers</div>
                {inqForm.containers.map((c, idx) => (
                  <div key={idx} className="flex flex-col gap-3 rounded-card border border-line-soft bg-canvas p-3">
                    <div className="flex h-7 items-center justify-between">
                      <span className="text-label font-semibold text-fg-muted">Container {idx + 1}</span>
                      {inqForm.containers.length > 1 && (
                        <Tooltip content="Remove container">
                          <Button variant="ghost" size="sm" className="w-7 px-0 text-fg-muted" icon={<X size={14} aria-hidden="true" />} aria-label={`Remove container ${idx + 1}`} onClick={() => setInqForm(p => ({ ...p, containers: p.containers.filter((_, i) => i !== idx) }))} />
                        </Tooltip>
                      )}
                    </div>
                    <div className={ROW}>
                      <Field label="Commodity Type">
                        {ids => <ComboBox {...ids} items={commodityItems} value={c.commodityType} allowsCustomValue menuTrigger="input"
                          onChange={v => updateContainer(idx, { commodityType: v })}
                          onPick={desc => { const m = hsCodes.find(r => r.description === desc); if (m) updateContainer(idx, { hs_code: m.hscode }) }}
                          placeholder="Search by commodity description..." />}
                      </Field>
                      <Field label="Commodity Name">
                        {ids => <Input {...ids} value={c.commodityName} onChange={e => updateContainer(idx, { commodityName: e.target.value })} placeholder="e.g. Cotton T-shirts" />}
                      </Field>
                    </div>
                    <div className={ROW}>
                      <Field label="Destination">
                        {ids => <Input {...ids} value={c.destination} onChange={e => updateContainer(idx, { destination: e.target.value })} placeholder="e.g. Hamburg/Germany" />}
                      </Field>
                      <Field label="Container Type">
                        {ids => <Select {...ids} value={c.containerType} onChange={v => updateContainer(idx, { containerType: v as ContainerType })} options={CONTAINER_OPTIONS} />}
                      </Field>
                    </div>
                    <div className="grid grid-cols-3 gap-x-4 gap-y-3">
                      <Field label="Qty">
                        {ids => <NumberInput {...ids} value={c.quantity} onChange={e => updateContainer(idx, { quantity: Math.max(1, Number(e.target.value)) })} min={1} />}
                      </Field>
                      <Field label="Weight (kg)">
                        {ids => <NumberInput {...ids} value={c.weight} onChange={e => updateContainer(idx, { weight: e.target.value === '' ? '' : Number(e.target.value) })} min={0} placeholder="e.g. 18000" />}
                      </Field>
                      <Field label="FCL / LCL">
                        {ids => <Select {...ids} value={c.isFcl ? 'FCL' : 'LCL'} onChange={v => updateContainer(idx, { isFcl: v === 'FCL' })} options={FCL_OPTIONS} />}
                      </Field>
                    </div>
                    <div className={ROW}>
                      <Field label="Zip Code">
                        {ids => <Input {...ids} value={c.zipCode} onChange={e => updateContainer(idx, { zipCode: e.target.value })} placeholder="e.g. 20095" />}
                      </Field>
                      <Field label="Free Time (days)">
                        {ids => <NumberInput {...ids} value={c.freeTime} onChange={e => updateContainer(idx, { freeTime: e.target.value === '' ? '' : Number(e.target.value) })} min={0} placeholder="e.g. 14" />}
                      </Field>
                    </div>
                    <div className={ROW}>
                      <Field label="Internal Ref / PO Number">
                        {ids => <Input {...ids} value={c.internal_reference ?? ''} onChange={e => updateContainer(idx, { internal_reference: e.target.value || undefined })} placeholder="e.g. PO-2026-0451" />}
                      </Field>
                      <Field label="Door Agent">
                        {ids => (
                          <TagInput
                            id={ids.id}
                            aria-labelledby={ids['aria-labelledby']}
                            values={c.doorAgents}
                            onChange={doorAgents => updateContainer(idx, { doorAgents })}
                            suggestions={linerList.map(l => l.name)}
                            placeholder="Type to add agents..."
                            formatLabel={formatLinerLabel}
                          />
                        )}
                      </Field>
                    </div>
                  </div>
                ))}
                <Button
                  size="sm"
                  className="self-start"
                  icon={<Plus size={14} aria-hidden="true" />}
                  onClick={() => {
                    const first = inqForm.containers[0]
                    setInqForm(p => ({ ...p, containers: [...p.containers, { ...emptyContainerLine(), commodityType: first?.commodityType ?? '', commodityName: first?.commodityName ?? '', destination: first?.destination ?? '' }] }))
                  }}
                >
                  Add Container
                </Button>
              </div>
            </>
          )}
          {activeCmd === 'new-customer' && (() => {
            const dupes = custForm.name.trim().length >= 2
              ? findDuplicateCustomers({ name: custForm.name.trim(), contact_person: custForm.contactPerson || undefined }, customers)
              : []
            return (
            <>
              <Field label="Customer Name" required>
                {ids => <Input {...ids} placeholder="e.g. Lanka Exports" value={custForm.name} onChange={e => setCustForm(p => ({ ...p, name: e.target.value }))} autoFocus />}
              </Field>
              {dupes.length > 0 && (
                <div role="status" className="rounded-card border border-warning-line bg-warning-bg px-3 py-2 text-label">
                  <div className="mb-1 flex items-center gap-1 font-bold text-warning">
                    <ShieldAlert size={12} aria-hidden="true" /> Possible duplicate{dupes.length > 1 ? 's' : ''} detected
                  </div>
                  {dupes.slice(0, 3).map(d => (
                    <div key={d.customer.id} className="mt-0.5 text-fg-label">
                      <strong>{d.customer.name}</strong> ({d.customer.id}) - {d.reasons.join(', ')} · score {d.score}
                    </div>
                  ))}
                </div>
              )}
              <div className={ROW}>
                <Field label="Customer Type">
                  {ids => <Select {...ids} value={custForm.customerType} onChange={v => setCustForm(p => ({ ...p, customerType: v as CustomerType }))} options={CUSTOMER_TYPE_OPTIONS} />}
                </Field>
                <Field label="Contact Person">
                  {ids => <Input {...ids} placeholder="e.g. John Silva" value={custForm.contactPerson} onChange={e => setCustForm(p => ({ ...p, contactPerson: e.target.value }))} />}
                </Field>
              </div>
              <div className={ROW}>
                <Field label="Contact Channel">
                  {ids => <Select {...ids} value={custForm.contactChannel} onChange={v => setCustForm(p => ({ ...p, contactChannel: v as NewCustomerForm['contactChannel'], contactChannelValue: '' }))} options={CONTACT_CHANNEL_OPTIONS} />}
                </Field>
                {custForm.contactChannel && (
                  <Field label={custForm.contactChannel === 'Email' ? 'Email Address' : custForm.contactChannel === 'WhatsApp' ? 'WhatsApp Number' : 'WeChat ID'}>
                    {ids => (
                      <Input
                        {...ids}
                        placeholder={custForm.contactChannel === 'Email' ? 'e.g. john@lanka.lk' : custForm.contactChannel === 'WhatsApp' ? 'e.g. +94 77 123 4567' : 'e.g. john_silva_lk'}
                        value={custForm.contactChannelValue}
                        onChange={e => setCustForm(p => ({ ...p, contactChannelValue: e.target.value }))}
                      />
                    )}
                  </Field>
                )}
              </div>
              <Field label="Location">
                {ids => <Input {...ids} placeholder="e.g. Colombo, Sri Lanka" value={custForm.location} onChange={e => setCustForm(p => ({ ...p, location: e.target.value }))} />}
              </Field>
              <div className={ROW}>
                <Field label="Tier">
                  {ids => <Select {...ids} value={custForm.tier} onChange={v => setCustForm(p => ({ ...p, tier: v as CustomerTier }))} options={TIER_OPTIONS} />}
                </Field>
                <Field label="Payment Terms">
                  {ids => <Select {...ids} value={custForm.payment} onChange={v => setCustForm(p => ({ ...p, payment: v as PaymentTerms }))} options={PAYMENT_OPTIONS} />}
                </Field>
              </div>
            </>
            )
          })()}
          {/* new-inquiry is handled by renderNewInquiryModal() */}
          {activeCmd === 'follow-up' && (
            <>
              <Field label="Customer" required>
                {customerCombo(fuForm.customer, v => setFuForm(p => ({ ...p, customer: v })))}
              </Field>
              <Field label="Follow-up Note" required>
                {ids => <Textarea {...ids} placeholder="e.g. Called, awaiting SI submission." value={fuForm.note} onChange={e => setFuForm(p => ({ ...p, note: e.target.value }))} rows={3} />}
              </Field>
              <Checkbox checked={fuForm.markComplete} onChange={v => setFuForm(p => ({ ...p, markComplete: v }))}>
                Mark inquiry as complete
              </Checkbox>
            </>
          )}
          {activeCmd === 'new-task' && (
            <>
              <Field label="Customer">
                {customerCombo(taskForm.customer, v => setTaskForm(p => ({ ...p, customer: v })))}
              </Field>
              <Field label="Task Description" required>
                {ids => <Input {...ids} placeholder="e.g. Send quotation" value={taskForm.task} onChange={e => setTaskForm(p => ({ ...p, task: e.target.value }))} />}
              </Field>
              <Field label="Due Date">
                {ids => <DatePicker {...ids} value={taskForm.dueDate} onChange={v => setTaskForm(p => ({ ...p, dueDate: v }))} />}
              </Field>
            </>
          )}
          {activeCmd === 'quote' && (
            <Field label="Customer" required>
              {customerCombo(quoteForm.customer, v => setQuoteForm({ customer: v }))}
            </Field>
          )}
          {activeCmd === 'lookup' && (
            <Field label="Search Query" required>
              {ids => <Input {...ids} placeholder="e.g. Hayleys Logistics, INQ-1041, shipments" value={lookupForm.query} onChange={e => setLookupForm({ query: e.target.value })} autoFocus />}
            </Field>
          )}
          {activeCmd === 'blacklist' && (
            <>
              <Field label="Customer" required>
                {customerCombo(blForm.customer, v => setBlForm(p => ({ ...p, customer: v })))}
              </Field>
              <Field label="Action">
                {ids => <Select {...ids} value={blForm.action} onChange={v => setBlForm(p => ({ ...p, action: v as 'add' | 'remove' }))} options={BLACKLIST_ACTION_OPTIONS} />}
              </Field>
            </>
          )}
          {activeCmd === 'credit-hold' && (
            <>
              <Field label="Customer" required>
                {customerCombo(chForm.customer, v => setChForm(p => ({ ...p, customer: v })))}
              </Field>
              <Field label="Action">
                {ids => <Select {...ids} value={chForm.action} onChange={v => setChForm(p => ({ ...p, action: v as 'add' | 'remove' }))} options={CREDIT_HOLD_ACTION_OPTIONS} />}
              </Field>
            </>
          )}
          {activeCmd === 'change-tier' && (
            <>
              <Field label="Customer" required>
                {customerCombo(tierForm.customer, v => setTierForm(p => ({ ...p, customer: v })))}
              </Field>
              <Field label="New Tier">
                {ids => <Select {...ids} value={tierForm.tier} onChange={v => setTierForm(p => ({ ...p, tier: v as CustomerTier }))} options={TIER_OPTIONS} />}
              </Field>
            </>
          )}
          {activeCmd === 'complete' && (
            <>
              <Field label="Customer" required>
                {customerCombo(completeForm.customer, v => setCompleteForm(p => ({ ...p, customer: v })))}
              </Field>
              <Field label="Note (optional)">
                {ids => <Input {...ids} placeholder="e.g. Booking confirmed" value={completeForm.note} onChange={e => setCompleteForm(p => ({ ...p, note: e.target.value }))} />}
              </Field>
            </>
          )}
          {activeCmd === 'new-booking' && (
            <>
              <Field label="Customer" required>
                {customerCombo(bookingForm.customer, v => setBookingForm(p => ({ ...p, customer: v })))}
              </Field>
              <Field label="Quote ID" required>
                {ids => <Input {...ids} placeholder="e.g. QUO-501" value={bookingForm.quoteId} onChange={e => setBookingForm(p => ({ ...p, quoteId: e.target.value }))} />}
              </Field>
              <Field label="Shipping Line">
                {ids => <Input {...ids} placeholder="e.g. Maersk, Hapag-Lloyd" value={bookingForm.shippingLine} onChange={e => setBookingForm(p => ({ ...p, shippingLine: e.target.value }))} />}
              </Field>
              <div className={ROW}>
                <Field label="Container Type">
                  {ids => <Input {...ids} placeholder="e.g. 20'GP, 40'HC" value={bookingForm.containerType} onChange={e => setBookingForm(p => ({ ...p, containerType: e.target.value }))} />}
                </Field>
                <Field label="Quantity">
                  {ids => <NumberInput {...ids} min="1" value={bookingForm.quantity} onChange={e => setBookingForm(p => ({ ...p, quantity: e.target.value }))} />}
                </Field>
              </div>
              <Checkbox checked={bookingForm.isUrgent} onChange={v => setBookingForm(p => ({ ...p, isUrgent: v }))}>
                Urgent - book directly with liner (skip Procurement)
              </Checkbox>
            </>
          )}
          {activeCmd === 'confirm-booking' && (
            <>
              <Field label="Booking ID" required>
                {ids => <Input {...ids} placeholder="e.g. BKG-901" value={confirmBkgForm.bookingId} onChange={e => setConfirmBkgForm(p => ({ ...p, bookingId: e.target.value }))} autoFocus />}
              </Field>
              <Field label="Vessel Name">
                {ids => <Input {...ids} placeholder="e.g. Ever Given" value={confirmBkgForm.vesselName} onChange={e => setConfirmBkgForm(p => ({ ...p, vesselName: e.target.value }))} />}
              </Field>
              <Field label="Voyage Number">
                {ids => <Input {...ids} placeholder="e.g. VOY-2026-042" value={confirmBkgForm.voyageNumber} onChange={e => setConfirmBkgForm(p => ({ ...p, voyageNumber: e.target.value }))} />}
              </Field>
            </>
          )}
          {activeCmd === 'release-booking' && (
            <>
              <Field label="Booking ID" required>
                {ids => <Input {...ids} placeholder="e.g. BKG-901" value={releaseBkgForm.bookingId} onChange={e => setReleaseBkgForm(p => ({ ...p, bookingId: e.target.value }))} autoFocus />}
              </Field>
              <Field label="Instructions / Note">
                {ids => <Textarea {...ids} placeholder="e.g. Container available at depot, collect by May 20" value={releaseBkgForm.note} onChange={e => setReleaseBkgForm(p => ({ ...p, note: e.target.value }))} rows={3} />}
              </Field>
            </>
          )}
        </div>
        <div className="flex justify-end gap-2 border-0 border-t border-line-soft px-4 py-2.5">
          <Button onClick={closeCommand}>Cancel</Button>
          <Button variant="primary" icon={<Send size={12} aria-hidden="true" />} onClick={submitForm} disabled={aiWaiting}>
            Send to AI
          </Button>
        </div>
      </section>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between border-0 border-b border-line-soft px-6 pt-4 pb-3">
        <div className="flex items-center gap-2">
          <Sparkles size={18} aria-hidden="true" className="text-primary" />
          <div>
            <h2 className="m-0 text-title font-bold text-fg">Command Center</h2>
            <div className="mt-0.5 text-label text-fg-muted">
              AI-powered assistant - ask questions, look up data, create records, and manage your sales workflow.
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div
            className={cn('flex items-center gap-1 text-label', aiConnected ? 'text-success' : 'text-fg-muted')}
            title={aiConnected ? 'AI assistant connected' : 'AI assistant offline'}
          >
            {aiConnected ? <Wifi size={13} aria-hidden="true" /> : <WifiOff size={13} aria-hidden="true" />}
            <span>{aiWaiting ? 'AI thinking...' : aiConnected ? 'AI online' : 'AI offline'}</span>
          </div>
          <span
            className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-label font-bold tracking-label uppercase"
            style={{ background: roleColor + '12', color: roleColor, borderColor: roleColor + '30' }}
          >
            {activeEmployee.name} - {ROLE_LABELS[activeRole]}
          </span>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 gap-4">
        {/* ---- Chat column ---- */}
        <div className="relative flex min-h-[480px] flex-1 flex-col overflow-hidden rounded-card border border-line-soft bg-surface">
          <div ref={scrollRef} className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
            {messages.map(m => (
              <ChatBubble key={m.id} message={m} />
            ))}
          </div>

          {/* Active form overlay above the input */}
          {renderForm()}

          <div className="flex items-end gap-3 border-0 border-t border-line-soft bg-canvas px-4 py-3.5">
            <Textarea
              ref={composerRef}
              aria-label="Message"
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Ask a question or give an instruction - or use a quick command on the right. Enter to send."
              rows={2}
              className="max-h-40 min-h-8 flex-1 resize-none leading-normal"
            />
            <Button
              variant="primary"
              className="px-4"
              icon={<Send size={12} aria-hidden="true" />}
              onClick={() => { send(); composerRef.current?.focus() }}
              disabled={!draft.trim() || aiWaiting}
            >
              {aiWaiting ? 'Waiting...' : 'Send'}
            </Button>
          </div>
        </div>

        {/* ---- Quick Commands sidebar ---- */}
        <div className="flex w-[210px] shrink-0 flex-col overflow-hidden rounded-card border border-line-soft bg-surface max-[1080px]:hidden">
          <div className="flex items-center gap-1.5 border-0 border-b border-line-soft px-3.5 py-3 text-label font-bold tracking-label text-fg-label uppercase">
            <ChevronRight size={13} aria-hidden="true" />
            <span>Quick Commands</span>
          </div>
          <div className="flex flex-1 flex-col gap-1 overflow-y-auto p-2">
            {QUICK_COMMANDS.map(cmd => {
              const allowed = allowedCommands.includes(cmd.id)
              const active = activeCmd === cmd.id
              return (
                <button
                  key={cmd.id}
                  type="button"
                  className={cn(
                    'group flex w-full items-center gap-1.5 rounded-card border border-transparent bg-transparent px-2 py-2 text-left font-sans text-control transition-colors',
                    allowed && 'hover:border-line-soft hover:bg-surface-hover',
                    active && 'border-primary bg-primary-subtle hover:border-primary hover:bg-primary-subtle',
                    !allowed && 'opacity-35',
                  )}
                  onClick={() => allowed && openCommand(cmd.id)}
                  title={allowed ? cmd.description : `Restricted - requires different role`}
                  disabled={!allowed}
                >
                  <span className="flex size-5.5 shrink-0 items-center justify-center" style={{ color: cmd.color }} aria-hidden="true">{cmd.icon}</span>
                  <span className={cn('font-mono font-semibold whitespace-nowrap', active ? 'text-primary' : 'text-fg-label group-hover:text-fg')}>{cmd.label}</span>
                  {!allowed && <Lock size={9} aria-hidden="true" className="ml-auto text-fg/30 opacity-60" />}
                </button>
              )
            })}
          </div>
          <div className="border-0 border-t border-line-soft px-3.5 py-2.5 text-label leading-normal text-fg-muted">
            Click a command to open a structured form. The AI will process your input.
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Shared sub-components                                              */
/* ------------------------------------------------------------------ */
// Display only: messages (and the state they are stored in) keep their original punctuation.
const displayText = (text: string) => text.replace(/\u2014/g, '-')

function ChatBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user'
  return (
    <div className={cn('flex max-w-full items-start gap-3', isUser && 'justify-end')}>
      <div
        aria-hidden="true"
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-full border',
          isUser ? 'order-2 border-transparent bg-primary text-white' : 'border-info-line bg-primary-subtle text-primary',
        )}
      >
        {isUser ? <UserIcon size={13} /> : <Sparkles size={13} />}
      </div>
      <div className={cn('flex max-w-[min(680px,78%)] flex-col gap-1', isUser && 'items-end')}>
        <div className="flex items-center gap-2 text-label text-fg-muted">
          <span className="font-bold text-fg-label">{isUser ? 'You' : 'AI Assistant'}</span>
          <span>{message.ts}</span>
        </div>
        <div
          className={cn(
            'rounded-card border px-3.5 py-2.5 text-control leading-relaxed whitespace-pre-wrap',
            isUser
              ? 'border-transparent bg-primary text-white'
              : message.variant === 'danger'
                ? 'border-danger-line bg-danger-bg text-fg'
                : message.variant === 'warning'
                  ? 'border-warning-line bg-warning-bg text-fg'
                  : 'border-line-soft bg-canvas text-fg',
          )}
        >
          {displayText(message.content)}
        </div>
      </div>
    </div>
  )
}
