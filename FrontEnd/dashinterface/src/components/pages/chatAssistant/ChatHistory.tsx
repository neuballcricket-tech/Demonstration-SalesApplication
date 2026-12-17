import { useState } from 'react'
import { MessageSquare, Pin, PinOff, Plus, Trash2 } from 'lucide-react'
import type { ConversationSummary } from '../../../api/assistant'
import { cn } from '../../../lib/cn'
import { Button, Modal } from '../../ui'
import { chatTitle, stamp } from './history'

interface ChatHistoryProps {
  /** null while the first page loads. */
  chats: ConversationSummary[] | null
  problem: string | null
  currentId: number | null
  /** A full page came back, so older chats may exist. */
  hasMore: boolean
  loadingMore: boolean
  /** Opening a chat or starting one waits while a reply is still arriving. */
  busy: boolean
  onOpen: (convId: number) => void
  onNew: () => void
  onMore: () => void
  onPin: (convId: number, pinned: boolean) => void
  /** Called once the user has confirmed. */
  onDelete: (convId: number) => void
}

/** The user's chats: pinned ones first, then the rest newest first, with New chat on top. */
export default function ChatHistory({
  chats, problem, currentId, hasMore, loadingMore, busy, onOpen, onNew, onMore, onPin, onDelete,
}: ChatHistoryProps) {
  const [deleting, setDeleting] = useState<ConversationSummary | null>(null)
  const pinned = chats?.filter(c => c.pinned) ?? []
  const recent = chats?.filter(c => !c.pinned) ?? []

  const row = (chat: ConversationSummary) => {
    const current = chat.conv_id === currentId
    return (
      <li
        key={chat.conv_id}
        className={cn(
          'group flex items-start rounded-control transition-colors hover:bg-surface-hover',
          current && 'bg-primary-subtle hover:bg-primary-subtle',
        )}
      >
        <button
          type="button"
          aria-current={current ? 'true' : undefined}
          disabled={busy && !current}
          onClick={() => onOpen(chat.conv_id)}
          className="flex min-w-0 flex-1 items-start gap-2 border-0 bg-transparent px-2 py-1.5 text-left font-sans disabled:opacity-60"
        >
          <MessageSquare size={13} aria-hidden="true" className={cn('mt-0.5 shrink-0', current ? 'text-primary' : 'text-fg-muted')} />
          <span className="flex min-w-0 flex-col">
            <span className={cn('truncate text-control', current ? 'font-semibold text-primary' : 'text-fg')}>{chatTitle(chat)}</span>
            <span className="text-label text-fg-muted">{stamp(chat.last_message_at)}</span>
          </span>
        </button>
        {/* Shown on hover or keyboard focus, so the list stays quiet */}
        <span className="flex shrink-0 items-center py-1 pr-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <Button
            size="sm"
            variant="ghost"
            className="w-6 px-0 text-fg-muted hover:text-fg"
            aria-label={chat.pinned ? 'Unpin chat' : 'Pin chat'}
            icon={chat.pinned ? <PinOff size={13} aria-hidden="true" /> : <Pin size={13} aria-hidden="true" />}
            onClick={() => onPin(chat.conv_id, !chat.pinned)}
          />
          <Button
            size="sm"
            variant="ghost"
            className="w-6 px-0 text-fg-muted hover:text-danger"
            aria-label="Delete chat"
            icon={<Trash2 size={13} aria-hidden="true" />}
            disabled={busy && current}
            onClick={() => setDeleting(chat)}
          />
        </span>
      </li>
    )
  }

  const section = (label: string, list: ConversationSummary[]) => (
    <>
      {pinned.length > 0 && <span aria-hidden="true" className="px-2 pt-2 pb-1 text-label font-bold tracking-label text-fg-label uppercase">{label}</span>}
      <ul aria-label={label} className="m-0 flex list-none flex-col gap-0.5 p-0">{list.map(row)}</ul>
    </>
  )

  return (
    <nav aria-label="Chat history" className="flex w-[240px] shrink-0 flex-col overflow-hidden rounded-card border border-line-soft bg-surface max-[1080px]:hidden">
      <div className="flex items-center justify-between gap-2 border-0 border-b border-line-soft px-3 py-2.5">
        <span className="text-label font-bold tracking-label text-fg-label uppercase">Chats</span>
        <Button size="sm" variant="primary" icon={<Plus size={12} aria-hidden="true" />} onClick={onNew} disabled={busy}>
          New chat
        </Button>
      </div>
      <div className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-1.5">
        {chats === null && !problem && <p className="m-0 px-2 py-2 text-label text-fg-muted">Loading chats...</p>}
        {problem && <p role="status" className="m-0 px-2 py-2 text-label text-warning">{problem}</p>}
        {chats?.length === 0 && <p className="m-0 px-2 py-2 text-label text-fg-muted">No chats yet. Your conversations will show here.</p>}
        {pinned.length > 0 && section('Pinned', pinned)}
        {recent.length > 0 && section('Recent', recent)}
        {hasMore && (
          <Button size="sm" variant="ghost" className="mt-1 self-center text-label" onClick={onMore} disabled={loadingMore}>
            {loadingMore ? 'Loading...' : 'Show older chats'}
          </Button>
        )}
      </div>
      <Modal
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete this chat?"
        size="sm"
        footer={(
          <>
            <Button onClick={() => setDeleting(null)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (deleting) onDelete(deleting.conv_id)
                setDeleting(null)
              }}
            >
              Delete
            </Button>
          </>
        )}
      >
        <p className="m-0 text-control text-fg">
          "{deleting && chatTitle(deleting)}" will be removed from your chats. Anything you confirmed in it stays saved.
        </p>
      </Modal>
    </nav>
  )
}
