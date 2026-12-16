import { apiRenewSignIn, backendSignIn } from './auth'
import { BASE, formatBackendError, getSessionBearerToken } from './client'

// ---------------------------------------------------------------------------
// AI assistant (/assistant). Every call needs the signed-in user's token: the backend decides
// what the user may do from it, never from anything the page sends.
// ---------------------------------------------------------------------------

export interface ActionPreview {
  title: string
  fields: { label: string; value: unknown }[]
  note?: string
  /** Pasted rates: the upload the AI is reading them into, shown on the card as they will be saved. */
  upload_id?: number
}

export type ActionStatus = 'proposed' | 'executing' | 'executed' | 'rejected' | 'failed' | 'expired'

/** Something the assistant wants to save. Nothing happens until the user confirms it. */
export interface AssistantAction {
  action_id: number
  conv_id: number
  tool_name: string
  args: Record<string, unknown>
  preview: ActionPreview
  status: ActionStatus
  result: Record<string, unknown> | null
  error: Record<string, unknown> | null
  expires_at: string
}

export interface AssistantCapabilities {
  roles: string[]
  permissions: string[]
  tools: { name: string; label: string; kind: 'read' | 'write'; description: string }[]
  /** The quick-command forms this user may use. */
  commands: string[]
  /** Parts of the backend that are down; their chat actions fail, the rest still works. */
  unavailable_modules: string[]
}

export interface CommandResult {
  kind: 'action' | 'result'
  conv_id: number | null
  action: AssistantAction | null
  result: Record<string, unknown> | null
}

/** A question the assistant asks with every option to pick from; the pick is the user's next message. */
export interface AssistantChoice {
  /** 'answer': any question, with likely answers as buttons; the user may type their own instead. */
  pick: 'carrier' | 'rate_type' | 'answer'
  question: string
  options: { value: string; label: string }[]
}

/** One accepted quotation option, shown above the booking form when the options disagree. */
export interface BookingOption {
  option_id: number
  cont_id: number
  container_type: string
  qty: number
  destination: string | null
  lin_id: number | null
  vessel: string | null
  voyage: string | null
  vessel_etd: string | null
  agreed_rate: string | null
  currency: string | null
}

/** One of the inquiry's commodities, to pick by name on the booking form. */
export interface BookingCommodity {
  com_id: number
  name: string | null
  hs_code: string | null
}

/** The new booking request, prefilled from the inquiry's accepted quotation. Every value can be changed. */
export interface NewBookingForm {
  form: 'new_booking'
  inq_id: number
  customer: string | null
  values: Record<string, unknown>
  options: BookingOption[]
  commodities: BookingCommodity[]
}

/** One of procurement's rates for a container, as the new-quotation form lists it. Money comes as exact strings. */
export interface QuotationRateOption {
  option_id: number
  rate_type: string | null
  liner: string | null
  vessel: string | null
  voyage: string | null
  etd: string | null
  eta: string | null
  rate: string | null
  currency: string | null
  /** False when the rate row is gone: the option cannot go on the quotation. */
  quotable: boolean
}

/** The new quotation: procurement's rates per container; values holds the deadline and any margins already stated. */
export interface NewQuotationForm {
  form: 'new_quotation'
  inq_id: number
  customer: string | null
  origin: string | null
  containers: { cont_id: number; container_type: string | null; options: QuotationRateOption[] }[]
  values: { acceptance_deadline: string; options: { option_id: number; margin: string; is_percentage: boolean }[] }
}

/** The customer's answer to a sent quotation: its options per container, with what was quoted. */
export interface QuotationAnswerFormData {
  form: 'quotation_answer'
  quote_id: number
  inq_id: number
  customer: string | null
  containers: {
    cont_id: number
    container_type: string | null
    qty: number | null
    options: { option_id: number; currency: string | null; final_amt: string | null; vessel: string | null; voyage: string | null }[]
  }[]
}

/** A form the assistant opens in the thread: the new booking request (prefilled), the release message to copy, the new
 * quotation, or the customer's answer to one. What the user sends from it is a quick command; the AI never saves by itself. */
export type AssistantForm =
  | NewBookingForm
  | { form: 'release_message'; booking_id: number; values: { message: string } }
  | NewQuotationForm
  | QuotationAnswerFormData

/** The server-sent events of one chat turn. */
export type AssistantEvent =
  | { event: 'step'; data: { id: string; name: string; status: 'running'; about?: string } }
  | { event: 'tool'; data: { id?: string; name: string; status: string; detail?: Record<string, unknown> } }
  | { event: 'action_proposed'; data: { action: AssistantAction } }
  | { event: 'choice'; data: AssistantChoice }
  | { event: 'form'; data: AssistantForm }
  /** The AI filled the form open in the chat: the fields it changed (null empties one). */
  | { event: 'form_fill'; data: { form: string; set: Record<string, unknown> } }
  | { event: 'delta'; data: { text: string } }
  | { event: 'error'; data: { error: string; message: string } }
  | { event: 'done'; data: { message_id: number | null; input_tokens: number; output_tokens: number } }

/** The error carries the HTTP status and the backend's error code (e.g. "action_rejected"). */
export type AssistantError = Error & { status: number; code?: string }

async function assistantError(method: string, path: string, res: Response): Promise<never> {
  const body = await res.json().catch(() => null) as { detail?: unknown } | null
  console.error(`${method} ${path} failed ${res.status}:`, body)
  const detail = body?.detail as { error?: string; fields?: { loc?: unknown[]; msg?: string }[] } | undefined
  let message = formatBackendError(res.status, body)
  // A command's form fields that failed validation (422 invalid_arguments)
  if (Array.isArray(detail?.fields) && detail.fields.length > 0) {
    message += ': ' + detail.fields.map(f => [Array.isArray(f.loc) ? f.loc.join('.') : '', f.msg].filter(Boolean).join(' ')).join('; ')
  }
  throw Object.assign(new Error(message), { status: res.status, code: typeof detail?.error === 'string' ? detail.error : undefined })
}

async function request(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, timeoutMs = 30_000): Promise<Response> {
  const send = async () => {
    await backendSignIn()
    const token = getSessionBearerToken()
    const headers: Record<string, string> = {}
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (token) headers.Authorization = `Bearer ${token}`
    return fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
  }
  let res = await send()
  // The token has expired: sign in again once and repeat the call
  if (res.status === 401 && await apiRenewSignIn()) res = await send()
  if (!res.ok) await assistantError(method, path, res)
  return res
}

export async function getCapabilities(): Promise<AssistantCapabilities> {
  return (await request('GET', '/assistant/capabilities')).json()
}

export async function createConversation(): Promise<{ conv_id: number }> {
  return (await request('POST', '/assistant/conversations', {})).json()
}

/** One of the user's chats, as the history column lists it. */
export interface ConversationSummary {
  conv_id: number
  title: string | null
  created_at: string
  last_message_at: string
  /** Pinned chats come first in the list. */
  pinned?: boolean
}

/** What a saved bubble showed besides its text: a reply's own events (steps, picker, form, error), replayed as
 * they came; or a quick lookup's result (`too_large` when it was not kept). */
export type SavedExtra =
  | { events: AssistantEvent[] }
  | { command: string; result?: Record<string, unknown>; too_large?: boolean }

export interface SavedMessage {
  msg_id: number
  role: 'user' | 'assistant'
  content: string | null
  created_at: string
  extra?: SavedExtra | null
}

/** A saved chat: its typed messages and replies, and the cards it proposed. */
export interface ConversationDetail extends ConversationSummary {
  messages: SavedMessage[]
  actions: (AssistantAction & { proposed_at: string })[]
}

export const CHATS_PER_PAGE = 50

/** The user's chats, most recently used first; `before` (the oldest shown) pages back further. */
export async function listConversations(before?: string): Promise<ConversationSummary[]> {
  const query = new URLSearchParams({ limit: String(CHATS_PER_PAGE), ...(before ? { before } : {}) })
  return (await request('GET', `/assistant/conversations?${query}`)).json()
}

export async function getConversation(convId: number): Promise<ConversationDetail> {
  return (await request('GET', `/assistant/conversations/${convId}`)).json()
}

export async function pinConversation(convId: number, pinned: boolean): Promise<ConversationSummary> {
  return (await request('PATCH', `/assistant/conversations/${convId}`, { pinned })).json()
}

/** Takes the chat off the user's list; what was confirmed in it stays saved. */
export async function deleteConversation(convId: number): Promise<void> {
  await request('DELETE', `/assistant/conversations/${convId}`)
}

export async function getAction(actionId: number): Promise<AssistantAction> {
  return (await request('GET', `/assistant/actions/${actionId}`)).json()
}

export async function confirmAction(actionId: number): Promise<AssistantAction> {
  return (await request('POST', `/assistant/actions/${actionId}/confirm`, {}, 60_000)).json()
}

export async function rejectAction(actionId: number): Promise<AssistantAction> {
  return (await request('POST', `/assistant/actions/${actionId}/reject`, {})).json()
}

/** A quick-command form: read commands answer at once, write commands come back as an action to confirm. */
/** The most of a quick command's line the chat keeps (the backend refuses more). */
const MAX_LABEL = 300

/** `label` is the line the thread shows for the command; the chat keeps it (cut to 300 characters, as a long paste
 * would be), so it comes back when reopened. */
export async function runCommand(command: string, args: Record<string, unknown>, convId: number | null, label?: string): Promise<CommandResult> {
  const kept = label && label.length > MAX_LABEL ? `${label.slice(0, MAX_LABEL - 1)}…` : label
  return (await request('POST', '/assistant/commands', { command, args, conv_id: convId, ...(kept ? { label: kept } : {}) }, 60_000)).json()
}

/** One `event:` / `data:` block of the stream, or null when it carries no data. */
function parseEvent(block: string): AssistantEvent | null {
  let event = 'message'
  const data: string[] = []
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith('event:')) event = line.slice(6).trim()
    else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
  }
  if (data.length === 0) return null
  try {
    return { event, data: JSON.parse(data.join('\n')) } as AssistantEvent
  } catch {
    return null
  }
}

/**
 * Sends a chat message and calls onEvent for each event as it arrives. A turn makes real AI calls
 * and can take half a minute. Resolves when the stream ends; rejects if the request fails.
 */
/** The quick-command form open in the chat while a message is sent: the AI fills it from the message. */
export interface OpenFormValues { name: string; values: Record<string, unknown> }

export async function sendMessage(convId: number, text: string, onEvent: (e: AssistantEvent) => void, form?: OpenFormValues): Promise<void> {
  const res = await request('POST', `/assistant/conversations/${convId}/messages`, form ? { text, form } : { text }, 120_000)
  if (!res.body) return
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    buffer += decoder.decode(value, { stream: !done })
    let end: RegExpExecArray | null
    while ((end = /\r?\n\r?\n/.exec(buffer))) {
      const event = parseEvent(buffer.slice(0, end.index))
      buffer = buffer.slice(end.index + end[0].length)
      if (event) onEvent(event)
    }
    if (done) break
  }
  const last = parseEvent(buffer)
  if (last) onEvent(last)
}
