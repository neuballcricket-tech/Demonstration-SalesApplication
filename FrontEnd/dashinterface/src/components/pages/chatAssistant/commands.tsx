import { Anchor, Archive, CircleCheck, CircleX, FileSpreadsheet, MessageSquareText, PackagePlus, Search, Ship, UserPlus, Users } from 'lucide-react'
import { COLOR } from '../../ui/tokens'

/* ------------------------------------------------------------------ */
/*  The quick commands the backend runs (POST /assistant/commands)     */
/* ------------------------------------------------------------------ */
export interface QuickCommand {
  /** The backend's command name. */
  id: string
  /** The backend command the form sends, when it is not `id` (/new booking first loads the draft to fill in). */
  submitAs?: string
  label: string
  icon: React.ReactNode
  color: string
  description: string
}

/** Every command the backend knows. The panel shows the ones /assistant/capabilities lists for the user. */
export const QUICK_COMMANDS: QuickCommand[] = [
  { id: 'new_customer',    label: '/new customer',    icon: <UserPlus size={14} />,        color: '#16a34a',     description: 'Add a customer and their main contact' },
  { id: 'new_inquiry',     label: '/new inquiry',     icon: <PackagePlus size={14} />,     color: '#0891b2',     description: 'Log a shipping inquiry' },
  { id: 'rates_from_text', label: '/rates from text', icon: <FileSpreadsheet size={14} />, color: '#7c3aed',     description: 'Paste carrier rates; check them and save to the Rate List' },
  { id: 'find_customer',   label: '/find customer',   icon: <Users size={14} />,           color: COLOR.primary, description: 'Look up a customer' },
  { id: 'find_inquiry',    label: '/find inquiry',    icon: <Search size={14} />,          color: '#64748b',     description: 'Look up inquiries' },
  { id: 'find_rates',      label: '/find rates',      icon: <Ship size={14} />,            color: '#0d9488',     description: 'Rates between two ports' },
  { id: 'new_booking',     label: '/new booking',     icon: <Anchor size={14} />,          color: '#2563eb',     description: 'Booking request from the accepted quotation', submitAs: 'booking_draft' },
  { id: 'confirm_booking', label: '/confirm booking', icon: <CircleCheck size={14} />,     color: '#16a34a',     description: 'The carrier accepted a booking' },
  { id: 'booking_failed',  label: '/booking failed',  icon: <CircleX size={14} />,         color: '#dc2626',     description: 'The carrier refused a booking' },
  { id: 'release_message', label: '/release message', icon: <MessageSquareText size={14} />, color: '#0891b2',   description: 'The release order as a message for the customer' },
  { id: 'close_inquiry',   label: '/close inquiry',   icon: <Archive size={14} />,         color: '#64748b',     description: 'Close a lost inquiry' },
]

/** How the cargo moves door or port to door or port: an inquiry's service mode, a booking's delivery type. */
export const SERVICE_MODES = [
  { value: 'PORT_TO_PORT', label: 'Port to Port' },
  { value: 'DOOR_TO_DOOR', label: 'Door to Door' },
  { value: 'PORT_TO_DOOR', label: 'Port to Door' },
  { value: 'DOOR_TO_PORT', label: 'Door to Port' },
]

/** Kinds of rate the backend's rates_from_text knows. Only these can be saved from the chat for now. */
export const RATE_TYPES = [
  { value: 'tariff', label: 'Tariff' },
  { value: 'nac', label: 'NAC' },
  { value: 'contracted', label: 'Contracted' },
  { value: 'spot', label: 'Spot (vessel-by-vessel)' },
  { value: 'fak', label: 'FAK' },
  { value: 'special', label: 'Special' },
]
export const CHAT_RATE_TYPES = new Set(['tariff'])

/* ------------------------------------------------------------------ */
/*  Results of the read commands, as text for the thread              */
/* ------------------------------------------------------------------ */
type Row = Record<string, unknown>
const rows = (value: unknown): Row[] => Array.isArray(value) ? value as Row[] : []
const text = (value: unknown) => value === null || value === undefined || value === '' ? '-' : String(value)

/** A read command's answer as text. A result with an error comes back as its message. */
export function formatResult(command: string, result: Row): string {
  if (typeof result.error === 'string') return typeof result.message === 'string' ? result.message : result.error
  if (command === 'find_customer') {
    const found = rows(result.customers)
    if (found.length === 0) return 'No customers match.'
    return [`Found ${found.length} customer${found.length === 1 ? '' : 's'}:`, ...found.map(c => `• ${text(c.name)} (#${text(c.cli_id)})`)].join('\n')
  }
  if (command === 'find_inquiry') {
    const found = rows(result.inquiries)
    if (found.length === 0) return 'No inquiries match.'
    return [
      `Found ${found.length} inquir${found.length === 1 ? 'y' : 'ies'}:`,
      ...found.map(i => `• #${text(i.inq_id)} ${text(i.customer)} - ${text(i.origin)} to ${text(i.destinations)} - ${text(i.workflow_stage)}`),
    ].join('\n')
  }
  if (command === 'find_rates') {
    const found = rows(result.rates)
    const lane = `${text(result.pol)} to ${text(result.pod)}`
    if (found.length === 0) return `No valid rates from ${lane}.`
    const total = Number(result.total ?? found.length)
    return [
      `${total} rate${total === 1 ? '' : 's'} from ${lane}${total > found.length ? `, the cheapest ${found.length} shown` : ''}:`,
      ...found.map(r => `• ${text(r.container_type)} ${text(r.liner)} - ${text(r.currency)} ${text(r.rate)} (${text(r.rate_type)}, valid to ${text(r.valid_to)})`),
    ].join('\n')
  }
  return JSON.stringify(result, null, 2)
}
