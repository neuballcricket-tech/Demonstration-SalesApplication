import { Anchor, Archive, CircleCheck, CircleX, FileSpreadsheet, FileText, MessageSquareText, PackagePlus, Search, Send, Ship, ThumbsUp, UserPlus, Users } from 'lucide-react'
import type { AssistantForm } from '../../../api/assistant'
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
  { id: 'new_quotation',   label: '/new quotation',   icon: <FileText size={14} />,        color: '#7c3aed',     description: "Quote an inquiry from procurement's rates", submitAs: 'quotation_draft' },
  { id: 'send_quotation',  label: '/send quotation',  icon: <Send size={14} />,            color: '#0891b2',     description: 'Mark a saved quotation as sent' },
  { id: 'quotation_answer', label: '/quotation answer', icon: <ThumbsUp size={14} />,      color: '#16a34a',     description: 'Record whether the customer accepted', submitAs: 'answer_form' },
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

/** A value as one markdown table cell, shown exactly as stored: markdown characters are escaped. */
const cell = (value: unknown) => text(value).replace(/\s+/g, ' ').replace(/([\\`*_{}[\]<>|#~])/g, '\\$1')

/** A markdown table: a header row, then one row per record. */
function table(headers: string[], body: unknown[][]): string {
  return [`| ${headers.join(' | ')} |`, `|${headers.map(() => '---').join('|')}|`, ...body.map(r => `| ${r.map(cell).join(' | ')} |`)].join('\n')
}

/** A read command's answer as the thread shows it, live or reopened: a form it opened, else its text. */
export function commandReply(command: string, result: Row): { content: string; form?: AssistantForm; markdown?: boolean; variant?: 'warning' } {
  if (typeof result.form === 'string') return { content: '', form: result as unknown as AssistantForm }
  return { content: formatResult(command, result), markdown: true, ...(typeof result.error === 'string' ? { variant: 'warning' as const } : {}) }
}

/** A read command's answer as markdown (a line, then a table). A result with an error comes back as its message. */
export function formatResult(command: string, result: Row): string {
  if (typeof result.error === 'string') return typeof result.message === 'string' ? result.message : result.error
  if (command === 'find_customer') {
    const found = rows(result.customers)
    if (found.length === 0) return 'No customers match.'
    const head = result.close_match === true ? 'No exact match. Did you mean:' : `Found ${found.length} customer${found.length === 1 ? '' : 's'}:`
    return `${head}\n\n${table(['#', 'Customer'], found.map(c => [c.cli_id, c.name]))}`
  }
  if (command === 'find_inquiry') {
    const found = rows(result.inquiries)
    if (found.length === 0) return 'No inquiries match.'
    const many = `${found.length} inquir${found.length === 1 ? 'y' : 'ies'}`
    const closeTo = rows(result.close_to).map(String)
    const head = closeTo.length > 0 ? `No exact match. Showing ${many} for ${closeTo.join(', ')}:` : `Found ${many}:`
    return `${head}\n\n${table(['#', 'Customer', 'Route', 'Stage'], found.map(i => [
      i.inq_id, i.customer, `${text(i.origin)} to ${text(i.destinations)}`, text(i.workflow_stage).replace(/_/g, ' '),
    ]))}`
  }
  if (command === 'find_rates') {
    const found = rows(result.rates)
    const lane = `${text(result.pol)} to ${text(result.pod)}`
    if (found.length === 0) return `No valid rates from ${lane}.`
    const total = Number(result.total ?? found.length)
    const head = `${total} rate${total === 1 ? '' : 's'} from ${lane}${total > found.length ? `, the cheapest ${found.length} shown` : ''}:`
    return `${head}\n\n${table(['Container', 'Carrier', 'Rate', 'Type', 'Valid to'], found.map(r => [
      r.container_type, r.liner, `${text(r.currency)} ${text(r.rate)}`, r.rate_type, r.valid_to,
    ]))}`
  }
  return '```\n' + JSON.stringify(result, null, 2) + '\n```'
}

/* ------------------------------------------------------------------ */
/*  Commands typed in the message box                                 */
/* ------------------------------------------------------------------ */
/** Lookups typed as "/find inquiry acme"; every other command opens its form. */
export const TYPED_COMMANDS = ['find_customer', 'find_inquiry'] as const
export type TypedCommand = typeof TYPED_COMMANDS[number]

const TYPED = /^\/find\s+(customer|inquiry)(?:\s+(.*))?$/i

/** A typed lookup the user may run, with its text; null for anything else (that goes to the AI). */
export function typedCommand(text: string, available: string[]): { command: TypedCommand; query: string } | null {
  const trimmed = text.trim()
  if (trimmed.includes('\n')) return null
  const match = TYPED.exec(trimmed)
  if (!match) return null
  const command = `find_${match[1].toLowerCase()}` as TypedCommand
  if (!available.includes(command)) return null
  return { command, query: (match[2] ?? '').replace(/\s+/g, ' ').trim() }
}

/** While the box holds "/" and the start of a command, the text that filters the menu; null when it should be closed. */
export function menuFilter(draft: string): string | null {
  if (!draft.startsWith('/') || draft.includes('\n')) return null
  if (/^\/find\s+(customer|inquiry)\s/i.test(draft)) return null      // the command is chosen: its text follows
  return draft.slice(1)
}

/** The DOM id of a command's row in the slash menu. */
export const optionId = (menuId: string, commandId: string) => `${menuId}-${commandId}`
