/*
 * The quick-command forms the chat fills: the user types the details in the chat, the AI fills the form
 * (form_fill events), or the user types into it. When each form can be sent, and exactly what it sends to the command
 * (the same arguments the command has always taken).
 */
import { CHAT_RATE_TYPES, RATE_TYPES, SERVICE_MODES } from './commands'
import { customerPrompt, inquiryPrompt, ratesPrompt } from './suggestedPrompts'

export const FILLABLE = ['new_customer', 'new_inquiry', 'find_rates', 'rates_from_text'] as const
export type FillableForm = typeof FILLABLE[number]
export type FormValues = Record<string, unknown>

export const isFillable = (id: string | null | undefined): id is FillableForm =>
  (FILLABLE as readonly string[]).includes(id ?? '')

export interface FormSpec {
  /** A reason the form can't be sent yet although nothing required is missing. */
  problem?: (v: FormValues) => string | null
  ready: (v: FormValues) => boolean
  toArgs: (v: FormValues) => Record<string, unknown>
  /** The line the thread shows for what was sent. */
  summary: (v: FormValues) => string
  /** The request as one sentence, with <placeholders> for what is still needed. */
  suggested: (v: FormValues) => string
  submitLabel: 'Prepare' | 'Search'
}

interface Container { container_type: string; qty: number; destination: string; temperature?: number | null }

const empty = (x: unknown) => x === null || x === undefined || x === '' || (Array.isArray(x) && x.length === 0) || x === false
const text = (x: unknown): string | null => empty(x) ? null : String(x)
/** Optional fields left empty are left out, so the backend sees them as not given. */
const opt = (x: unknown) => empty(x) ? undefined : x
const str = (x: unknown) => (text(x) ?? '').trim()
const containersOf = (v: FormValues): Container[] => Array.isArray(v.containers) ? v.containers as Container[] : []
const portNames = (v: FormValues): Record<string, string> => (v.ports && typeof v.ports === 'object' ? v.ports : {}) as Record<string, string>
const port = (v: FormValues, code: unknown) => {
  const c = text(code)
  if (!c) return null
  const name = portNames(v)[c]
  return name ? `${name} (${c})` : c
}
const serviceLabel = (x: unknown) => SERVICE_MODES.find(o => o.value === x)?.label ?? text(x)
const rateTypeLabel = (x: unknown) => RATE_TYPES.find(o => o.value === x)?.label ?? text(x)

const has = (v: FormValues, ...keys: string[]) => keys.every(k => !empty(v[k]))

// ── /new customer ───────────────────────────────────────────────────────────
const customer: FormSpec = {
  ready: v => has(v, 'name', 'addr_street_ln', 'addr_city', 'addr_country', 'contact_name'),
  toArgs: v => ({
    name: str(v.name), addr_street_ln: str(v.addr_street_ln), addr_city: str(v.addr_city), addr_country: str(v.addr_country),
    vat_no: opt(v.vat_no), tin: opt(v.tin),
    contact: { name: str(v.contact_name), designation: opt(v.contact_designation), email: opt(v.contact_email), phone: opt(v.contact_phone) },
  }),
  summary: v => `/new customer - ${str(v.name)}, ${str(v.addr_city)}, ${str(v.addr_country)}; contact ${str(v.contact_name)}`,
  suggested: v => customerPrompt({
    name: str(v.name), street: str(v.addr_street_ln), city: str(v.addr_city), country: str(v.addr_country),
    contact: str(v.contact_name), designation: str(v.contact_designation), email: str(v.contact_email), phone: str(v.contact_phone),
  }),
  submitLabel: 'Prepare',
}

// ── /new inquiry ────────────────────────────────────────────────────────────

const inquiry: FormSpec = {
  ready: v => has(v, 'cli_id', 'origin') && (has(v, 'cp_id') || has(v, 'contact_name'))
    && containersOf(v).length > 0 && containersOf(v).every(c => c.qty >= 1 && !empty(c.destination)),
  toArgs: v => ({
    cli_id: v.cli_id,
    ...(has(v, 'cp_id') ? { cp_id: v.cp_id } : { contact_name: str(v.contact_name) }),
    origin: v.origin,
    containers: containersOf(v).map(c => ({
      container_type: c.container_type, qty: c.qty, destination: c.destination,
      ...(c.temperature != null ? { temperature: c.temperature } : {}),
    })),
    commodity: opt(v.commodity), cargo_ready_date: opt(v.cargo_ready_date), incoterm: opt(v.incoterm),
    service_mode: opt(v.service_mode), remark: opt(v.remark),
  }),
  summary: v => `/new inquiry - ${str(v.customer)}, from ${str(v.origin)}: `
    + containersOf(v).map(c => `${c.qty}x ${c.container_type} to ${c.destination}`).join(', '),
  suggested: v => {
    const list = containersOf(v)
    return inquiryPrompt({
      customer: str(v.customer), contact: str(v.contact) || str(v.contact_name), origin: port(v, v.origin) ?? '',
      containers: (list.length ? list : [{ container_type: '40HC', qty: 1, destination: '', temperature: null }]).map(c => ({
        qty: c.qty, type: c.container_type, destination: port(v, c.destination) ?? '', temperature: c.temperature != null ? String(c.temperature) : '',
      })),
      commodity: str(v.commodity), readyDate: str(v.cargo_ready_date), incoterm: str(v.incoterm),
      serviceMode: empty(v.service_mode) ? '' : serviceLabel(v.service_mode) ?? '',
    })
  },
  submitLabel: 'Prepare',
}

// ── /find rates ─────────────────────────────────────────────────────────────
const rates: FormSpec = {
  ready: v => has(v, 'pol', 'pod'),
  toArgs: v => ({ pol: v.pol, pod: v.pod, cargo_ready_date: opt(v.cargo_ready_date), container_type: opt(v.container_type) }),
  summary: v => `/find rates - ${str(v.pol)} to ${str(v.pod)}${has(v, 'container_type') ? `, ${str(v.container_type)}` : ''}`
    + `${has(v, 'cargo_ready_date') ? `, ready ${str(v.cargo_ready_date)}` : ''}`,
  suggested: v => `Find rates from ${str(v.pol) || '<port of loading>'} to ${str(v.pod) || '<port of discharge>'}`
    + `${has(v, 'container_type') ? ` for ${str(v.container_type)}` : ''}${has(v, 'cargo_ready_date') ? `, cargo ready ${str(v.cargo_ready_date)}` : ''}.`,
  submitLabel: 'Search',
}

// ── /rates from text ────────────────────────────────────────────────────────
const rateText: FormSpec = {
  problem: v => !empty(v.rate_type) && !CHAT_RATE_TYPES.has(String(v.rate_type))
    ? `Saving ${rateTypeLabel(v.rate_type)} rates here is not available yet. Only Tariff rates can be sent for now.`
    : null,
  ready: v => has(v, 'lin_id', 'text') && CHAT_RATE_TYPES.has(String(v.rate_type)),
  toArgs: v => ({ lin_id: v.lin_id, rate_type: v.rate_type, text: v.text }),
  summary: v => `/rates from text - ${str(v.carrier)}, ${rateTypeLabel(v.rate_type)}\n${text(v.text) ?? ''}`,
  suggested: v => ratesPrompt(str(v.carrier), empty(v.rate_type) ? '' : rateTypeLabel(v.rate_type) ?? ''),
  submitLabel: 'Prepare',
}

export const FORM_SPECS: Record<FillableForm, FormSpec> = {
  new_customer: customer, new_inquiry: inquiry, find_rates: rates, rates_from_text: rateText,
}

/** The AI's changes merged into the form: a null value empties that field. */
export function mergeFill(values: FormValues, set: FormValues): FormValues {
  const next = { ...values }
  for (const [k, x] of Object.entries(set)) {
    if (x === null) delete next[k]
    else next[k] = x
  }
  return next
}

/** What the backend is told the form holds. The pasted rates stay in the browser: only that there are some. */
export function sentValues(form: FillableForm, values: FormValues): FormValues {
  if (form !== 'rates_from_text' || !('text' in values)) return values
  const { text: pasted, ...rest } = values
  return empty(pasted) ? rest : { ...rest, has_text: true }
}

/** Anything the user would lose by closing the form. */
export const hasValues = (values: FormValues) => Object.values(values).some(x => !empty(x))
