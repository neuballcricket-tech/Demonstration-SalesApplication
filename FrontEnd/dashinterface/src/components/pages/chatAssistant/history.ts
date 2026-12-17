import type { AssistantAction, AssistantChoice, AssistantEvent, AssistantForm, ConversationDetail, ConversationSummary, SavedMessage } from '../../../api/assistant'
import { commandReply } from './commands'
import { applyStepEvent, type AgentStep } from './steps'

/** A form in the thread, and the write its Send proposes: once that card exists, the form was sent. */
const SAVED_BY: Record<string, string> = {
  new_booking: 'create_booking',
  new_quotation: 'create_quotation',
  quotation_answer: 'record_quotation_answer',
}

/** A thread message rebuilt from a saved chat (a subset of the chat page's message). */
export interface HistoryMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  ts: string
  markdown?: boolean
  variant?: 'danger' | 'warning'
  actions?: AssistantAction[]
  steps?: AgentStep[]
  choice?: AssistantChoice & { picked?: string }
  form?: AssistantForm
  formSent?: boolean
}

/** "2026-12-15 16:02" in local time, as the thread shows times. */
export function stamp(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** A chat's name in the list: its first message; one started from a command reads as the command. */
export function chatTitle(chat: Pick<ConversationSummary, 'conv_id' | 'title'>): string {
  const title = chat.title?.trim()
  if (!title) return `Chat #${chat.conv_id}`
  return title.startsWith('/') ? title.replace(/_/g, ' ') : title
}

const TOO_LARGE = 'This result was too large to keep. Run the command again to see it.'

/** A saved reply: its text, then its own events replayed as they came (steps ticked off, picker, form, error). */
function savedReply(m: SavedMessage, events: AssistantEvent[]): Partial<HistoryMessage> {
  let steps: AgentStep[] = []
  const out: Partial<HistoryMessage> = { content: m.content ?? '', markdown: true }
  for (const e of events) {
    steps = applyStepEvent(steps, e)
    if (e.event === 'choice') out.choice = e.data
    else if (e.event === 'form') out.form = e.data
    else if (e.event === 'error') {
      out.content = out.content ? `${out.content}\n\n${e.data.message}` : e.data.message
      out.variant = 'danger'
    }
  }
  steps = applyStepEvent(steps, { event: 'done', data: { message_id: m.msg_id, input_tokens: 0, output_tokens: 0 } })
  return steps.length ? { ...out, steps } : out
}

function fromSaved(m: SavedMessage): Partial<HistoryMessage> {
  const extra = m.extra
  if (extra && 'events' in extra) return savedReply(m, extra.events)
  if (extra && 'command' in extra) return extra.result ? commandReply(extra.command, extra.result) : { content: TOO_LARGE }
  return { content: m.content ?? '', ...(m.role === 'assistant' ? { markdown: true } : {}) }
}

/**
 * A saved chat as a thread: messages as written (replies formatted), each card where it was proposed, and what
 * each bubble showed besides its text: steps, the question asked (answered by the next message), a form the AI
 * opened (sent once a booking card followed), a quick command's line and result.
 */
export function threadFromConversation(chat: Pick<ConversationDetail, 'conv_id' | 'title' | 'messages' | 'actions'>): HistoryMessage[] {
  const items: { at: number; order: number; message: HistoryMessage }[] = [
    ...chat.messages.filter(m => m.content || m.extra).map(m => ({
      at: Date.parse(m.created_at), order: 0,
      message: { id: `m-${m.msg_id}`, role: m.role, ts: stamp(m.created_at), content: '', ...fromSaved(m) },
    })),
    ...chat.actions.map(a => ({
      at: Date.parse(a.proposed_at), order: 1,
      message: { id: `a-${a.action_id}`, role: 'assistant' as const, content: '', ts: stamp(a.proposed_at), actions: [a] },
    })),
  ]
  const thread = items.sort((x, y) => x.at - y.at || x.order - y.order).map(i => i.message)
  return thread.map((m, i) => {
    const later = thread.slice(i + 1)
    if (m.choice) {
      const answer = later.find(n => n.role === 'user')
      return answer ? { ...m, choice: { ...m.choice, picked: answer.content } } : m
    }
    const saves = m.form && SAVED_BY[m.form.form]
    if (saves) {
      return { ...m, formSent: later.some(n => n.actions?.some(a => a.tool_name === saves)) }
    }
    return m
  })
}
