import type { AssistantAction, ConversationDetail, ConversationSummary } from '../../../api/assistant'

/** A thread message rebuilt from a saved chat (a subset of the chat page's message). */
export interface HistoryMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  ts: string
  markdown?: boolean
  actions?: AssistantAction[]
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

/**
 * A saved chat as a thread: messages as written (replies formatted), each card where it was proposed.
 * Look-up results and forms are not saved on the server, so they do not come back.
 */
export function threadFromConversation(chat: Pick<ConversationDetail, 'conv_id' | 'title' | 'messages' | 'actions'>): HistoryMessage[] {
  const items: { at: number; order: number; message: HistoryMessage }[] = [
    ...chat.messages.filter(m => m.content).map(m => ({
      at: Date.parse(m.created_at), order: 0,
      message: { id: `m-${m.msg_id}`, role: m.role, content: m.content ?? '', ts: stamp(m.created_at), ...(m.role === 'assistant' ? { markdown: true } : {}) },
    })),
    ...chat.actions.map(a => ({
      at: Date.parse(a.proposed_at), order: 1,
      message: { id: `a-${a.action_id}`, role: 'assistant' as const, content: '', ts: stamp(a.proposed_at), actions: [a] },
    })),
  ]
  return items.sort((x, y) => x.at - y.at || x.order - y.order).map(i => i.message)
}
