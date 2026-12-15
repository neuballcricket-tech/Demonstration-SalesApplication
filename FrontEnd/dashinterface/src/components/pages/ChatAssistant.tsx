import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Send, Sparkles, User as UserIcon, Wifi, WifiOff, ChevronRight, AlertTriangle } from 'lucide-react'
import { usePersistentState } from '../../hooks'
import { nowStamp, ROLE_LABELS, ROLE_COLORS, type Inquiry, type Customer, type LinerRecord } from '../../types'
import { useRole } from '../../RoleContext'
import {
  confirmAction, createConversation, getAction, getCapabilities, rejectAction, runCommand, sendMessage,
  type AssistantAction, type AssistantCapabilities, type AssistantChoice, type AssistantError, type AssistantEvent,
  type AssistantForm,
} from '../../api/assistant'
import { Button, Textarea } from '../ui'
import { cn } from '../../lib/cn'
import ActionCard from './chatAssistant/ActionCard'
import AgentSteps from './chatAssistant/AgentSteps'
import { applyStepEvent, type AgentStep } from './chatAssistant/steps'
import ChoicePicker from './chatAssistant/ChoicePicker'
import ReleaseMessage from './chatAssistant/ReleaseMessage'
import BookingForm from './chatAssistant/BookingForm'
import AssistantText from './chatAssistant/AssistantText'
import CommandForm from './chatAssistant/CommandForm'
import { QUICK_COMMANDS, formatResult } from './chatAssistant/commands'

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */
interface ChatAssistantProps {
  inquiries: Inquiry[]
  customers: Customer[]
  linerList: LinerRecord[]
  onRefreshData?: () => void
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  ts: string
  variant?: 'danger' | 'warning'
  /** The reply is still arriving. */
  pending?: boolean
  /** What the assistant did on the way to the reply, as it happens. */
  steps?: AgentStep[]
  /** What the assistant wants to save, each waiting for Confirm or Reject. */
  actions?: AssistantAction[]
  /** A question to answer by picking one of its options; `picked` once answered. */
  choice?: AssistantChoice & { picked?: string }
  /** A form the assistant opened: the booking form or the release message. */
  form?: AssistantForm
  /** The booking form was sent; its card to confirm is further down. */
  formSent?: boolean
  /** Written by the AI in markdown, so shown formatted; command results keep their lines as written. */
  markdown?: boolean
}

type Connection = 'connecting' | 'online' | 'signed-out' | 'offline'

const GREETING: ChatMessage = {
  id: 'sys-1',
  role: 'assistant',
  ts: nowStamp(),
  content:
    "Hi - I'm an AI assistant for ABC Logistics. I can look up customers, inquiries and rates, log new inquiries, " +
    'and send carrier rates you paste to rate review, depending on your role. Before anything is saved I show you ' +
    'what will be saved, and nothing is saved until you confirm.\n\nAsk me anything, or use the quick commands on the right!',
}

const OFFLINE_REPLY: Record<Exclude<Connection, 'online'>, string> = {
  connecting: 'The AI assistant is still connecting. Please try again in a moment.',
  'signed-out': 'The AI assistant needs a backend sign-in. Sign in with a Sales, Customer Service, Finance or Procurement test login to use it.',
  offline: 'AI assistant is offline. Please make sure the backend server is running.',
}

const connectionOf = (err: unknown): Connection => (err as AssistantError).status === 401 ? 'signed-out' : 'offline'
const errorMessage = (err: unknown) => err instanceof Error ? err.message : 'Something went wrong'

export default function ChatAssistant({
  customers,
  linerList,
  onRefreshData,
}: ChatAssistantProps) {
  const { activeEmployee, activeRole } = useRole()
  const roleColor = ROLE_COLORS[activeRole]

  // Kept per user, so the next user of this browser does not see this user's thread
  const [messages, setMessages] = usePersistentState<ChatMessage[]>(`chat-messages-${activeEmployee.id}`, [GREETING])
  const [convId, setConvId] = usePersistentState<number | null>(`chat-conversation-${activeEmployee.id}`, null)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [capabilities, setCapabilities] = useState<AssistantCapabilities | null>(null)
  const [connection, setConnection] = useState<Connection>('connecting')
  const [activeCmd, setActiveCmd] = useState<string | null>(null)
  const [deciding, setDeciding] = useState<number | null>(null)
  const [problems, setProblems] = useState<Record<number, string>>({})
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const composerRef = useRef<HTMLTextAreaElement | null>(null)
  const messagesRef = useRef(messages)
  messagesRef.current = messages

  const loadCapabilities = (): Promise<Connection> => getCapabilities().then(
    caps => { setCapabilities(caps); setConnection('online'); return 'online' as const },
    err => { const why = connectionOf(err); setCapabilities(null); setConnection(why); return why },
  )

  useEffect(() => {
    void loadCapabilities()
    // A reply cut off by leaving the page stays cut off
    setMessages(prev => prev.some(m => m.pending)
      ? prev.map(m => m.pending ? { ...m, pending: false, content: m.content || 'The reply was interrupted.', variant: m.content ? m.variant : 'warning' } : m)
      : prev)
    // Cards still waiting may have expired or been decided elsewhere
    void refreshActions(openActionIds())
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  // The composer grows with what is typed or pasted (CSS max-height caps it, then it scrolls)
  useLayoutEffect(() => {
    const el = composerRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [draft])

  const push = (message: Omit<ChatMessage, 'id' | 'ts'>): string => {
    const id = `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    setMessages(prev => [...prev, { id, ts: nowStamp(), ...message }])
    return id
  }
  const update = (id: string, change: (m: ChatMessage) => ChatMessage) =>
    setMessages(prev => prev.map(m => m.id === id ? change(m) : m))

  const updateAction = (action: AssistantAction) =>
    setMessages(prev => prev.map(m => m.actions?.some(a => a.action_id === action.action_id)
      ? { ...m, actions: m.actions.map(a => a.action_id === action.action_id ? action : a) }
      : m))

  const openActionIds = () => messagesRef.current
    .flatMap(m => m.actions ?? [])
    .filter(a => a.status === 'proposed' || a.status === 'executing')
    .map(a => a.action_id)

  const refreshActions = (ids: number[]) =>
    Promise.all(ids.map(id => getAction(id).then(updateAction, () => {})))

  const toolLabel = (name: string) => capabilities?.tools.find(t => t.name === name)?.label ?? name.replace(/_/g, ' ')

  const onEvent = (replyId: string, e: AssistantEvent) => {
    update(replyId, m => ({ ...m, steps: applyStepEvent(m.steps ?? [], e) }))
    switch (e.event) {
      case 'action_proposed':
        update(replyId, m => ({ ...m, actions: [...(m.actions ?? []), e.data.action] }))
        break
      case 'choice':
        update(replyId, m => ({ ...m, choice: e.data }))
        break
      case 'form':
        update(replyId, m => ({ ...m, form: e.data }))
        break
      case 'delta':
        update(replyId, m => ({ ...m, content: m.content ? `${m.content}\n\n${e.data.text}` : e.data.text }))
        break
      case 'error':
        update(replyId, m => ({ ...m, content: m.content ? `${m.content}\n\n${e.data.message}` : e.data.message, variant: 'danger' }))
        break
      case 'done':
        break
    }
  }

  // ------- Chat: every message goes to the assistant, which streams its reply -------
  const send = async (text?: string) => {
    const message = (text ?? draft).trim()
    if (!message || busy) return
    push({ role: 'user', content: message })
    setDraft('')

    setBusy(true)
    try {
      const why = connection === 'online' ? connection : await loadCapabilities()
      if (why !== 'online') {
        push({ role: 'assistant', content: OFFLINE_REPLY[why], variant: 'danger' })
        return
      }
      // The backend closes cards left open when a new message arrives
      const superseded = openActionIds()
      const replyId = push({ role: 'assistant', content: '', pending: true, markdown: true })
      try {
        let conv = convId ?? (await createConversation()).conv_id
        setConvId(conv)
        try {
          await sendMessage(conv, message, e => onEvent(replyId, e))
        } catch (err) {
          // The saved conversation belongs to an earlier sign-in: start a new one
          if ((err as AssistantError).status !== 404) throw err
          conv = (await createConversation()).conv_id
          setConvId(conv)
          await sendMessage(conv, message, e => onEvent(replyId, e))
        }
      } catch (err) {
        update(replyId, m => ({ ...m, content: errorMessage(err), variant: 'danger' }))
      }
      update(replyId, m => ({
        ...m,
        pending: false,
        steps: m.steps?.map(s => s.status === 'running' ? { ...s, status: 'ok' } : s),
        content: m.content || (m.actions?.length || m.choice || m.form ? '' : "The AI assistant didn't respond. Please try again."),
        variant: m.content || m.actions?.length || m.choice || m.form ? m.variant : 'danger',
      }))
      await refreshActions(superseded)
    } finally {
      setBusy(false)
    }
  }

  const onKeyDown: React.KeyboardEventHandler<HTMLTextAreaElement> = e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void send()
    }
  }

  // ------- Confirm / Reject -------
  const decide = async (action: AssistantAction, approve: boolean) => {
    setDeciding(action.action_id)
    setProblems(prev => Object.fromEntries(Object.entries(prev).filter(([id]) => Number(id) !== action.action_id)))
    try {
      const decided = await (approve ? confirmAction : rejectAction)(action.action_id)
      updateAction(decided)
      if (decided.status === 'executed') onRefreshData?.()
    } catch (err) {
      setProblems(prev => ({ ...prev, [action.action_id]: errorMessage(err) }))
      // It may have been decided or have expired meanwhile
      await refreshActions([action.action_id])
    } finally {
      setDeciding(null)
    }
  }

  // ------- Quick commands: the form's fields go straight to the backend, no AI involved -------
  const closeCommand = () => {
    setActiveCmd(null)
    composerRef.current?.focus()
  }

  /** Runs a quick command; true once the backend took it. */
  const submitCommand = async (command: string, args: Record<string, unknown>, summary: string): Promise<boolean> => {
    setBusy(true)
    push({ role: 'user', content: summary })
    try {
      const res = await runCommand(command, args, convId)
      if (res.conv_id != null) setConvId(res.conv_id)
      if (res.kind === 'action' && res.action) {
        push({ role: 'assistant', content: '', actions: [res.action] })
      } else {
        const result = res.result ?? {}
        if (typeof result.form === 'string') push({ role: 'assistant', content: '', form: result as unknown as AssistantForm })
        else push({ role: 'assistant', content: formatResult(command, result), variant: typeof result.error === 'string' ? 'warning' : undefined })
      }
      closeCommand()
      return true
    } catch (err) {
      // The form stays open, so its fields can be fixed
      push({ role: 'assistant', content: errorMessage(err), variant: 'danger' })
      if ((err as AssistantError).status === 401) setConnection('signed-out')
      return false
    } finally {
      setBusy(false)
    }
  }

  const commands = QUICK_COMMANDS.filter(c => capabilities?.commands.includes(c.id))
  const command = QUICK_COMMANDS.find(c => c.id === activeCmd)
  const unavailable = capabilities?.unavailable_modules ?? []
  const status = busy ? 'AI thinking...'
    : connection === 'online' ? 'AI online'
    : connection === 'connecting' ? 'Connecting...'
    : connection === 'signed-out' ? 'Sign-in needed'
    : 'AI offline'

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between border-0 border-b border-line-soft px-6 pt-4 pb-3">
        <div className="flex items-center gap-2">
          <Sparkles size={18} aria-hidden="true" className="text-primary" />
          <div>
            <h2 className="m-0 text-title font-bold text-fg">Command Center</h2>
            <div className="mt-0.5 text-label text-fg-muted">
              AI-powered assistant - ask questions, look up data, and log records. You confirm before anything is saved.
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div
            className={cn('flex items-center gap-1 text-label', connection === 'online' ? 'text-success' : 'text-fg-muted')}
            title={connection === 'online' ? 'AI assistant connected' : 'AI assistant not available'}
          >
            {connection === 'online' ? <Wifi size={13} aria-hidden="true" /> : <WifiOff size={13} aria-hidden="true" />}
            <span>{status}</span>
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
              <ChatBubble key={m.id} message={m} stepLabel={toolLabel}>
                {m.actions?.map(a => (
                  <ActionCard
                    key={a.action_id}
                    action={a}
                    deciding={deciding === a.action_id}
                    problem={problems[a.action_id]}
                    onConfirm={() => void decide(a, true)}
                    onReject={() => void decide(a, false)}
                  />
                ))}
                {m.form?.form === 'new_booking' && (
                  <BookingForm
                    draft={m.form}
                    linerList={linerList}
                    busy={busy}
                    sent={!!m.formSent}
                    onSubmit={(args, summary) => void submitCommand('new_booking', args, summary)
                      .then(ok => { if (ok) update(m.id, msg => ({ ...msg, formSent: true })) })}
                  />
                )}
                {m.form?.form === 'release_message' && (
                  <ReleaseMessage bookingId={m.form.booking_id} message={m.form.values.message} />
                )}
                {m.choice && (
                  <ChoicePicker
                    choice={m.choice}
                    answered={m.choice.picked}
                    // Only the latest question can be answered
                    disabled={busy || m.id !== messages[messages.length - 1]?.id}
                    onPick={label => {
                      update(m.id, msg => ({ ...msg, choice: msg.choice && { ...msg.choice, picked: label } }))
                      void send(label)
                    }}
                  />
                )}
              </ChatBubble>
            ))}
          </div>

          {/* Active form above the input */}
          {command && (
            <CommandForm
              key={command.id}
              command={command}
              customers={customers}
              linerList={linerList}
              busy={busy}
              onSubmit={(args, summary) => void submitCommand(command.submitAs ?? command.id, args, summary)}
              onClose={closeCommand}
            />
          )}

          <div className="flex items-end gap-3 border-0 border-t border-line-soft bg-canvas px-4 py-3.5">
            <Textarea
              ref={composerRef}
              aria-label="Message"
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Ask a question, give an instruction or paste a carrier's rates - or use a quick command on the right. Enter to send."
              rows={2}
              className="max-h-60 min-h-8 flex-1 resize-none overflow-y-auto leading-normal"
            />
            <Button
              variant="primary"
              className="px-4"
              icon={<Send size={12} aria-hidden="true" />}
              onClick={() => { void send(); composerRef.current?.focus() }}
              disabled={!draft.trim() || busy}
            >
              {busy ? 'Waiting...' : 'Send'}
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
            {commands.map(cmd => {
              const active = activeCmd === cmd.id
              return (
                <button
                  key={cmd.id}
                  type="button"
                  className={cn(
                    'group flex w-full items-center gap-1.5 rounded-card border border-transparent bg-transparent px-2 py-2 text-left font-sans text-control transition-colors hover:border-line-soft hover:bg-surface-hover',
                    active && 'border-primary bg-primary-subtle hover:border-primary hover:bg-primary-subtle',
                  )}
                  onClick={() => setActiveCmd(cmd.id)}
                  title={cmd.description}
                >
                  <span className="flex size-5.5 shrink-0 items-center justify-center" style={{ color: cmd.color }} aria-hidden="true">{cmd.icon}</span>
                  <span className={cn('font-mono font-semibold whitespace-nowrap', active ? 'text-primary' : 'text-fg-label group-hover:text-fg')}>{cmd.label}</span>
                </button>
              )
            })}
            {commands.length === 0 && (
              <p className="m-0 px-2 py-2 text-label text-fg-muted">
                {connection === 'online' ? 'No quick commands for your role yet.' : 'Quick commands appear once the AI assistant is online.'}
              </p>
            )}
          </div>
          {unavailable.length > 0 && (
            <div role="status" className="flex gap-1.5 border-0 border-t border-line-soft bg-warning-bg px-3.5 py-2.5 text-label leading-normal text-fg">
              <AlertTriangle size={12} aria-hidden="true" className="mt-0.5 shrink-0 text-warning" />
              <span>Unavailable right now: {unavailable.map(m => m.replace(/_/g, ' ')).join(', ')}. Everything else works.</span>
            </div>
          )}
          <div className="border-0 border-t border-line-soft px-3.5 py-2.5 text-label leading-normal text-fg-muted">
            Click a command to open a structured form. Look-ups answer at once; anything to save waits for your Confirm.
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
const displayText = (text: string) => text.replace(/—/g, '-')

function ChatBubble({ message, stepLabel, children }: { message: ChatMessage; stepLabel?: (name: string) => string; children?: React.ReactNode }) {
  const isUser = message.role === 'user'
  const content = message.content
  // Still working and nothing to show yet: the live steps take the reply's place
  const working = !!message.pending && !content && !message.actions?.length && !message.choice && !message.form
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
        {(working || (message.steps?.length ?? 0) > 0) && (
          <AgentSteps steps={message.steps ?? []} working={working} label={stepLabel ?? (name => name.replace(/_/g, ' '))} />
        )}
        {content && (
          <div
            className={cn(
              'rounded-card border px-3.5 py-2.5 text-control leading-relaxed',
              !message.markdown && 'whitespace-pre-wrap',
              isUser
                ? 'border-transparent bg-primary text-white'
                : message.variant === 'danger'
                  ? 'border-danger-line bg-danger-bg text-fg'
                  : message.variant === 'warning'
                    ? 'border-warning-line bg-warning-bg text-fg'
                    : 'border-line-soft bg-canvas text-fg',
            )}
          >
            {message.markdown ? <AssistantText text={displayText(content)} /> : displayText(content)}
          </div>
        )}
        {children}
      </div>
    </div>
  )
}
