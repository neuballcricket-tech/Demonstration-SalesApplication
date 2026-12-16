import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Send, SquareSlash, Sparkles, User as UserIcon, Wifi, WifiOff } from 'lucide-react'
import { usePersistentState } from '../../hooks'
import { nowStamp, ROLE_LABELS, ROLE_COLORS, type Inquiry, type Customer, type LinerRecord } from '../../types'
import { useRole } from '../../RoleContext'
import {
  CHATS_PER_PAGE, confirmAction, createConversation, deleteConversation, getAction, getCapabilities, getConversation,
  listConversations, pinConversation, rejectAction, runCommand, sendMessage,
  type AssistantAction, type ConversationSummary, type AssistantCapabilities, type AssistantChoice, type AssistantError, type AssistantEvent,
  type AssistantForm,
} from '../../api/assistant'
import { Button, Modal } from '../ui'
import { cn } from '../../lib/cn'
import ActionCard from './chatAssistant/ActionCard'
import AgentSteps from './chatAssistant/AgentSteps'
import { applyStepEvent, type AgentStep } from './chatAssistant/steps'
import ChoicePicker from './chatAssistant/ChoicePicker'
import ReleaseMessage from './chatAssistant/ReleaseMessage'
import BookingForm from './chatAssistant/BookingForm'
import QuotationAnswerForm from './chatAssistant/QuotationAnswerForm'
import QuotationForm from './chatAssistant/QuotationForm'
import AssistantText from './chatAssistant/AssistantText'
import CopyReply from './chatAssistant/CopyReply'
import { copyText } from './chatAssistant/copyText'
import CommandForm from './chatAssistant/CommandForm'
import FormCard from './chatAssistant/FormCard'
import { hasValues, isFillable, mergeFill, sentValues, type FillableForm, type FormValues } from './chatAssistant/formSpecs'
import { QUICK_COMMANDS, TYPED_COMMANDS, commandReply, menuFilter, optionId, typedCommand, type QuickCommand } from './chatAssistant/commands'
import SlashMenu from './chatAssistant/SlashMenu'
import ChatHistory from './chatAssistant/ChatHistory'
import { threadFromConversation } from './chatAssistant/history'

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
  /** Markdown (an AI reply or a command result's table), so shown formatted; older saved results are plain lines. */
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
    'what will be saved, and nothing is saved until you confirm.\n\nAsk me anything, or press / for commands.',
}

const OFFLINE_REPLY: Record<Exclude<Connection, 'online'>, string> = {
  connecting: 'The AI assistant is still connecting. Please try again in a moment.',
  'signed-out': 'The AI assistant needs a backend sign-in. Sign in with a Sales, Customer Service, Finance or Procurement test login to use it.',
  offline: 'AI assistant is offline. Please make sure the backend server is running.',
}

const connectionOf = (err: unknown): Connection => (err as AssistantError).status === 401 ? 'signed-out' : 'offline'
// What to type while a form is open, as the message box's placeholder
const FORM_HINT: Record<FillableForm, string> = {
  new_customer: 'company name is Acme Traders',
  new_inquiry: 'customer Acme, 2 x 40HC to Hamburg',
  find_rates: 'Colombo to Hamburg',
  rates_from_text: 'carrier MSC, tariff',
}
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
  const [cmdTs, setCmdTs] = useState('')
  // The open quick-command form the chat fills: its values, the ones the latest message changed, and a number
  // that changes whenever a form opens or closes, so a reply that streams in late never fills another form.
  const [formValues, setFormValues] = useState<FormValues>({})
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set())
  const formSession = useRef(0)
  // Where in the thread the open form was opened: later messages show under it, as the ones filling it
  const [formAt, setFormAt] = useState(0)
  /** A field typed or picked in the form itself: it takes the value, and is no longer marked as the AI's. */
  const editForm = (set: FormValues) => {
    setFormValues(v => mergeFill(v, set))
    setChanged(prev => new Set([...prev].filter(k => !(k in set))))
  }
  // Something that would throw away a filled form, waiting for the user to say Discard
  const [discarding, setDiscarding] = useState<(() => void) | null>(null)
  // The dialog keeps focus while it is open, so the message box gets it once the dialog has gone
  const focusAfterDialog = useRef(false)
  useEffect(() => {
    if (discarding || !focusAfterDialog.current) return
    focusAfterDialog.current = false
    composerRef.current?.focus()
  }, [discarding])
  // The "/" menu: opened by its button, or by typing "/" (until Esc, for that text)
  const [menuButtonOpen, setMenuButtonOpen] = useState(false)
  const [menuDismissedFor, setMenuDismissedFor] = useState<string | null>(null)
  const [menuIndex, setMenuIndex] = useState(0)
  const [hint, setHint] = useState<string | null>(null)
  const menuId = useId()
  const composerAreaRef = useRef<HTMLDivElement | null>(null)
  const [deciding, setDeciding] = useState<number | null>(null)
  const [problems, setProblems] = useState<Record<number, string>>({})
  const [chats, setChats] = useState<ConversationSummary[] | null>(null)
  const [chatsProblem, setChatsProblem] = useState<string | null>(null)
  const [moreChats, setMoreChats] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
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

  // ------- Chat history: the newest page, refreshed after each exchange -------
  const loadChats = () => listConversations().then(
    // The first page starts with every pinned chat; a full page of the others means older ones may exist
    page => { setChats(page); setMoreChats(page.filter(c => !c.pinned).length === CHATS_PER_PAGE); setChatsProblem(null) },
    () => setChatsProblem("Couldn't load your chats."),
  )
  useEffect(() => {
    if (connection === 'online') void loadChats()
  }, [connection])

  const loadOlderChats = async () => {
    const oldest = chats?.at(-1)          // pinned chats come first, so this is the oldest recent one
    if (!oldest) return
    setLoadingMore(true)
    try {
      const page = await listConversations(oldest.last_message_at)
      setChats(prev => [...(prev ?? []), ...page.filter(c => !prev?.some(p => p.conv_id === c.conv_id))])
      setMoreChats(page.length === CHATS_PER_PAGE)
    } catch {
      setChatsProblem("Couldn't load older chats.")
    } finally {
      setLoadingMore(false)
    }
  }

  /** Empties the form the chat fills; a fill still on its way for the old one is then ignored. */
  const resetForm = () => {
    formSession.current += 1
    setFormValues({})
    setChanged(new Set())
  }
  const resetComposer = () => {
    resetForm()
    setActiveCmd(null)
    setDraft('')
    setHint(null)
    setMenuButtonOpen(false)
    setProblems({})
  }
  /** Runs then() at once, or after Discard when a filled form would be lost. */
  const unlessFormFilled = (then: () => void) => {
    if (isFillable(activeCmd) && hasValues(formValues)) setDiscarding(() => then)
    else then()
  }
  const newChat = () => {
    resetComposer()
    setConvId(null)
    setMessages([{ ...GREETING, ts: nowStamp() }])
    composerRef.current?.focus()
  }
  const pinChat = async (id: number, pinned: boolean) => {
    try {
      await pinConversation(id, pinned)
      await loadChats()
    } catch {
      setChatsProblem(`Couldn't ${pinned ? 'pin' : 'unpin'} that chat. Please try again.`)
    }
  }
  const deleteChat = async (id: number) => {
    try {
      await deleteConversation(id)
      setChats(prev => prev?.filter(c => c.conv_id !== id) ?? null)
      setChatsProblem(null)
      if (id === convId) newChat()
    } catch {
      setChatsProblem("Couldn't delete that chat. Please try again.")
    }
  }
  const openChat = async (id: number) => {
    if (id === convId) return
    try {
      const chat = await getConversation(id)
      resetComposer()
      setConvId(id)
      setMessages(threadFromConversation(chat))
      setChatsProblem(null)
    } catch {
      setChatsProblem("Couldn't open that chat. Please try again.")
    }
  }

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])
  // A form that opens is shown from its top, where its first fields are
  const formTurnRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (activeCmd) formTurnRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [activeCmd])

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

  const onEvent = (replyId: string, e: AssistantEvent, session: number) => {
    update(replyId, m => ({ ...m, steps: applyStepEvent(m.steps ?? [], e) }))
    switch (e.event) {
      case 'form_fill':
        // Not into a form closed, switched or reopened since the message was sent
        if (session !== formSession.current) break
        setFormValues(v => mergeFill(v, e.data.set))
        setChanged(prev => new Set([...prev, ...Object.keys(e.data.set)]))
        break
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
        // pieces of the reply as it is written; a later reply in the turn starts with its own paragraph break
        update(replyId, m => ({ ...m, content: m.content + e.data.text }))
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
    // The open form goes with the message as it is now; only this message's fills are highlighted
    const session = formSession.current
    const form = isFillable(activeCmd) ? { name: activeCmd, values: sentValues(activeCmd, formValues) } : undefined
    if (form) setChanged(new Set())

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
          await sendMessage(conv, message, e => onEvent(replyId, e, session), form)
        } catch (err) {
          // The saved conversation belongs to an earlier sign-in: start a new one
          if ((err as AssistantError).status !== 404) throw err
          conv = (await createConversation()).conv_id
          setConvId(conv)
          await sendMessage(conv, message, e => onEvent(replyId, e, session), form)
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
      void loadChats()
    } finally {
      setBusy(false)
    }
  }

  /** Enter or Send: a typed lookup ("/find inquiry acme") runs as a command; anything else goes to the AI. */
  const submitDraft = () => {
    const typed = typedCommand(draft, capabilities?.commands ?? [])
    if (!typed) return void send()
    if (busy) return
    if (typed.command === 'find_customer' && !typed.query) return setHint('Type a customer name after /find customer')
    const label = typed.command === 'find_customer' ? '/find customer' : '/find inquiry'
    setDraft('')
    void submitCommand(typed.command, typed.query ? { query: typed.query } : {}, `${label} - ${typed.query || 'latest'}`)
  }

  const onKeyDown: React.KeyboardEventHandler<HTMLTextAreaElement> = e => {
    if (menuOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        if (menuCommands.length > 0) {
          const step = e.key === 'ArrowDown' ? 1 : -1
          setMenuIndex(i => (i + step + menuCommands.length) % menuCommands.length)
        }
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        closeMenu()
        return
      }
      // Enter picks the highlighted command, unless a whole lookup is typed already ("/find inquiry")
      if (e.key === 'Enter' && !e.shiftKey && !typedCommand(draft, capabilities?.commands ?? [])) {
        e.preventDefault()
        const picked = menuCommands[menuIndex]
        if (picked) pickCommand(picked)
        return
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      setMenuButtonOpen(false)
      submitDraft()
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
    resetForm()
    setActiveCmd(null)
    composerRef.current?.focus()
  }

  /** Runs a quick command; true once the backend took it. Only the open form's own command closes it. */
  const submitCommand = async (command: string, args: Record<string, unknown>, summary: string, fromOpenForm = false): Promise<boolean> => {
    setBusy(true)
    push({ role: 'user', content: summary })
    try {
      const res = await runCommand(command, args, convId, summary)
      if (res.conv_id != null) { setConvId(res.conv_id); void loadChats() }
      if (res.kind === 'action' && res.action) {
        push({ role: 'assistant', content: '', actions: [res.action] })
      } else {
        push({ role: 'assistant', ...commandReply(command, res.result ?? {}) })
      }
      if (fromOpenForm) closeCommand()
      else composerRef.current?.focus()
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

  const renderMessage = (m: ChatMessage) => (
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
      {m.form?.form === 'new_quotation' && (
        <QuotationForm
          draft={m.form}
          busy={busy}
          sent={!!m.formSent}
          onSubmit={(args, summary) => void submitCommand('new_quotation', args, summary)
            .then(ok => { if (ok) update(m.id, msg => ({ ...msg, formSent: true })) })}
        />
      )}
      {m.form?.form === 'quotation_answer' && (
        <QuotationAnswerForm
          draft={m.form}
          busy={busy}
          sent={!!m.formSent}
          onSubmit={(args, summary) => void submitCommand('quotation_answer', args, summary)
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
  )

  const commands = QUICK_COMMANDS.filter(c => capabilities?.commands.includes(c.id))
  const command = QUICK_COMMANDS.find(c => c.id === activeCmd)
  const unavailable = capabilities?.unavailable_modules ?? []

  // ------- The "/" menu -------
  const typedFilter = menuFilter(draft)
  const menuOpen = menuButtonOpen || (typedFilter !== null && menuDismissedFor !== draft)
  const words = (typedFilter ?? '').trim().toLowerCase()
  const menuCommands = words ? commands.filter(c => c.label.slice(1).toLowerCase().includes(words)) : commands
  const closeMenu = () => {
    setMenuButtonOpen(false)
    setMenuDismissedFor(draft)
  }
  const pickCommand = (cmd: QuickCommand) => {
    setMenuButtonOpen(false)
    setMenuIndex(0)
    if ((TYPED_COMMANDS as readonly string[]).includes(cmd.id)) {
      setDraft(`${cmd.label} `)
      composerRef.current?.focus()
      return
    }
    const fromSlash = draft.startsWith('/')         // the "/new..." that opened the menu is done with
    unlessFormFilled(() => {
      resetForm()
      if (fromSlash) setDraft('')
      setActiveCmd(cmd.id)
      setFormAt(messagesRef.current.length)
      setCmdTs(nowStamp())
      composerRef.current?.focus()
    })
  }
  // A click outside the menu and the message box closes the menu
  useEffect(() => {
    if (!menuButtonOpen) return
    const onDown = (e: MouseEvent) => {
      if (!composerAreaRef.current?.contains(e.target as Node)) setMenuButtonOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [menuButtonOpen])
  const status = busy ? 'AI thinking...'
    : connection === 'online' ? 'AI online'
    : connection === 'connecting' ? 'Connecting...'
    : connection === 'signed-out' ? 'Sign-in needed'
    : 'AI offline'

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between px-6 pt-4 pb-3">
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
          <div ref={scrollRef} role="log" aria-label="Conversation" className="flex min-h-40 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
            {(command ? messages.slice(0, formAt) : messages).map(renderMessage)}
            {/* The open form is the AI's turn where it was opened; the messages that fill it follow, grouped under it */}
            {command && (
              <>
              <div ref={formTurnRef} className="scroll-mt-4">
              <ChatBubble message={{ id: 'form', role: 'assistant', content: '', ts: cmdTs }}>
                {isFillable(command.id) ? (
                  <>
                    <p className="m-0 text-control text-fg">Type the details in the chat and I'll fill this in.</p>
                    <FormCard
                      key={command.id}
                      form={command.id}
                      command={command}
                      customers={customers}
                      linerList={linerList}
                      values={formValues}
                      changed={changed}
                      busy={busy}
                      onChange={editForm}
                      onSubmit={(args, summary) => void submitCommand(command.submitAs ?? command.id, args, summary, true)}
                      onCancel={() => unlessFormFilled(closeCommand)}
                    />
                  </>
                ) : (
                  <CommandForm
                    key={command.id}
                    command={command}
                    busy={busy}
                    onSubmit={(args, summary) => void submitCommand(command.submitAs ?? command.id, args, summary, true)}
                    onClose={closeCommand}
                  />
                )}
              </ChatBubble>
              </div>
              {messages.length > formAt && (
                <div role="group" aria-label={`Filling ${command.label}`} className="ml-10 flex flex-col gap-4 border-0 border-l-2 border-primary-subtle pl-4">
                  {messages.slice(formAt).map(renderMessage)}
                </div>
              )}
              </>
            )}
          </div>

          <div ref={composerAreaRef} className="relative border-0 border-t border-line-soft bg-canvas px-4 py-3.5">
            {menuOpen && (
              <SlashMenu
                id={menuId}
                commands={menuCommands}
                activeIndex={Math.min(menuIndex, menuCommands.length - 1)}
                unavailable={unavailable}
                emptyText={
                  connection !== 'online' ? 'Commands appear once the AI assistant is online.'
                    : commands.length === 0 ? 'No commands for your role yet.'
                    : 'No command matches.'
                }
                onPick={pickCommand}
              />
            )}
            {/* One box, like a chat app's: the "/" button, the message and Send share a line the height of a button */}
            <div className="flex items-end gap-1 rounded-card border border-line bg-surface p-1 transition-colors focus-within:border-primary focus-within:shadow-[var(--shadow-focus)]">
              <Button
                variant="ghost"
                className="w-8 shrink-0 px-0 text-fg-muted hover:text-fg"
                aria-label="Commands"
                aria-haspopup="listbox"
                aria-expanded={menuOpen}
                icon={<SquareSlash size={16} aria-hidden="true" />}
                onClick={() => {
                  if (menuOpen) closeMenu()
                  else { setMenuButtonOpen(true); setMenuIndex(0) }
                  composerRef.current?.focus()
                }}
              />
              <textarea
                ref={composerRef}
                aria-label="Message"
                aria-controls={menuOpen ? menuId : undefined}
                aria-activedescendant={menuOpen && menuCommands[menuIndex] ? optionId(menuId, menuCommands[menuIndex].id) : undefined}
                value={draft}
                onChange={e => { setDraft(e.target.value); setMenuIndex(0); setHint(null) }}
                onKeyDown={onKeyDown}
                placeholder={command && isFillable(command.id)
                  ? `Tell me what to put in the ${command.label} form, e.g. "${FORM_HINT[command.id]}". Enter to send.`
                  : "Ask a question, give an instruction or paste a carrier's rates. Type / for commands, Enter to send."}
                rows={1}
                className="max-h-60 min-h-8 flex-1 resize-none overflow-y-auto border-0 bg-transparent px-1.5 py-1.5 font-sans text-control leading-5 text-fg outline-none placeholder:text-fg-muted focus-visible:shadow-none"
              />
              <Button
                variant="primary"
                className="shrink-0 px-4"
                icon={<Send size={12} aria-hidden="true" />}
                onClick={() => { submitDraft(); composerRef.current?.focus() }}
                disabled={!draft.trim() || busy}
              >
                {busy ? 'Waiting...' : 'Send'}
              </Button>
            </div>
            {hint && <p role="status" className="m-0 mt-1.5 pl-10 text-label text-warning">{hint}</p>}
          </div>
        </div>

        <ChatHistory
          chats={chats}
          problem={connection === 'online' ? chatsProblem : 'Your chats show here once the AI assistant is online.'}
          currentId={convId}
          hasMore={moreChats}
          loadingMore={loadingMore}
          busy={busy}
          onOpen={id => { if (id !== convId) unlessFormFilled(() => void openChat(id)) }}
          onNew={() => unlessFormFilled(newChat)}
          onMore={() => void loadOlderChats()}
          onPin={(id, pinned) => void pinChat(id, pinned)}
          onDelete={id => void deleteChat(id)}
        />
        <Modal
          isOpen={discarding !== null}
          onClose={() => setDiscarding(null)}
          title="Discard this form?"
          size="sm"
          footer={(
            <>
              <Button onClick={() => setDiscarding(null)}>Keep editing</Button>
              <Button
                variant="danger"
                onClick={() => {
                  const then = discarding
                  focusAfterDialog.current = true
                  setDiscarding(null)
                  then?.()
                }}
              >
                Discard
              </Button>
            </>
          )}
        >
          <p className="m-0 text-control text-fg">The details you gave for {command?.label} will be lost.</p>
        </Modal>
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
    <div data-turn={message.role} className={cn('flex max-w-full items-start gap-3', isUser && 'justify-end')}>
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
        {content && !isUser && !message.pending && (
          <CopyReply text={message.markdown ? copyText(displayText(content)) : displayText(content)} />
        )}
        {children}
      </div>
    </div>
  )
}
