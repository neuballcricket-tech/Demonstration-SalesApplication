import type { AssistantEvent } from '../../../api/assistant'

/** One thing the assistant did on the way to its reply: a tool call, from its start to its end. */
export interface AgentStep {
  id: string
  name: string
  status: 'running' | 'ok' | 'error'
  /** What it was about, e.g. the port text or the route, so repeated steps can be told apart. */
  about?: string
  /** Why it failed, as the backend's error code. */
  error?: string
}

// What each tool is doing, then what it did. Tools not listed use their label from /assistant/capabilities.
const WORDING: Record<string, [doing: string, done: string]> = {
  find_customers: ['Looking up customers', 'Looked up customers'],
  get_customer: ['Opening the customer', 'Opened the customer'],
  find_inquiries: ['Searching inquiries', 'Searched inquiries'],
  get_inquiry: ['Opening the inquiry', 'Opened the inquiry'],
  find_rates: ['Finding rates', 'Found rates'],
  resolve_port: ['Matching the port', 'Matched the port'],
  list_liners: ['Checking carriers', 'Checked carriers'],
  ask_rate_detail: ['Getting the choices ready', 'Got the choices ready'],
  ask_user: ['Preparing a question', 'Asked a question'],
  create_inquiry: ['Preparing the inquiry', 'Prepared the inquiry'],
  create_customer: ['Preparing the customer', 'Prepared the customer'],
  submit_rate_text: ['Starting to read the rates', 'Started reading the rates'],
  fill_customer_form: ['Filling the form', 'Filled the form'],
  fill_inquiry_form: ['Filling the form', 'Filled the form'],
  fill_rates_search_form: ['Filling the form', 'Filled the form'],
  fill_rate_text_form: ['Filling the form', 'Filled the form'],
}

/** The line shown for a step. `label` is the tool's label, for tools without their own wording. */
export function stepText(step: AgentStep, label: string): string {
  const [doing, done] = WORDING[step.name] ?? [label, label]
  const about = step.about ? ` · ${step.about}` : ''
  if (step.status === 'running') return doing + about
  if (step.status === 'ok') return done + about
  return `${label}${about}: ${(step.error ?? 'failed').replace(/_/g, ' ')}`
}

const settle = (steps: AgentStep[], status: 'ok' | 'error') =>
  steps.map(s => s.status === 'running' ? { ...s, status } : s)

/** The steps after one event of the turn. A step ends with its "tool" event, or with whatever comes next. */
export function applyStepEvent(steps: AgentStep[], e: AssistantEvent): AgentStep[] {
  switch (e.event) {
    case 'step':
      return [...steps, { id: e.data.id, name: e.data.name, status: 'running', ...(e.data.about ? { about: e.data.about } : {}) }]
    case 'tool': {
      const ended: AgentStep = { id: e.data.id ?? e.data.name, name: e.data.name, status: e.data.status === 'ok' ? 'ok' : 'error', ...(e.data.status === 'ok' ? {} : { error: e.data.status }) }
      const i = steps.findIndex(s => s.status === 'running' && (e.data.id ? s.id === e.data.id : s.name === e.data.name))
      return i < 0 ? [...steps, ended] : steps.map((s, j) => j === i ? { ...ended, ...(s.about ? { about: s.about } : {}) } : s)
    }
    case 'error':
      return settle(steps, 'error')
    default:      // a card, a picker, the answer or the end: whatever was running has finished
      return settle(steps, 'ok')
  }
}
