import { AlertTriangle } from 'lucide-react'
import { cn } from '../../../lib/cn'
import type { QuickCommand } from './commands'

interface SlashMenuProps {
  /** The listbox's id, which the message box points at. */
  id: string
  /** The commands to show, already filtered. */
  commands: QuickCommand[]
  /** The highlighted one (arrow keys); -1 for none. */
  activeIndex: number
  /** Modules that are down, named in the footer. */
  unavailable: string[]
  /** Shown when there is no command to list. */
  emptyText: string
  onPick: (command: QuickCommand) => void
}

export const optionId = (menuId: string, commandId: string) => `${menuId}-${commandId}`

/** The role's commands, opened from the "/" button or by typing "/" in the message box. */
export default function SlashMenu({ id, commands, activeIndex, unavailable, emptyText, onPick }: SlashMenuProps) {
  return (
    <div className="absolute bottom-full left-4 z-20 mb-1.5 flex max-h-80 w-[440px] max-w-[calc(100%-2rem)] flex-col overflow-hidden rounded-card border border-line-soft bg-surface shadow-lg">
      <ul id={id} role="listbox" aria-label="Commands" className="m-0 flex-1 list-none overflow-y-auto p-1">
        {commands.map((cmd, i) => (
          <li
            key={cmd.id}
            id={optionId(id, cmd.id)}
            role="option"
            aria-label={`${cmd.label} - ${cmd.description}`}
            aria-selected={i === activeIndex}
            // Keep the focus in the message box while clicking
            onMouseDown={e => e.preventDefault()}
            onClick={() => onPick(cmd)}
            className={cn(
              'flex cursor-pointer items-center gap-2 rounded-control px-2 py-1.5 transition-colors hover:bg-surface-hover',
              i === activeIndex && 'bg-primary-subtle hover:bg-primary-subtle',
            )}
          >
            <span className="flex size-5.5 shrink-0 items-center justify-center" style={{ color: cmd.color }} aria-hidden="true">{cmd.icon}</span>
            <span className="font-mono text-control font-semibold whitespace-nowrap text-fg">{cmd.label}</span>
            <span className="truncate text-label text-fg-muted">{cmd.description}</span>
          </li>
        ))}
        {commands.length === 0 && <li role="presentation" className="px-2.5 py-2 text-label text-fg-muted">{emptyText}</li>}
      </ul>
      {unavailable.length > 0 && (
        <div className="flex gap-1.5 border-0 border-t border-line-soft bg-warning-bg px-3 py-2 text-label leading-normal text-fg">
          <AlertTriangle size={12} aria-hidden="true" className="mt-0.5 shrink-0 text-warning" />
          <span>Unavailable right now: {unavailable.map(m => m.replace(/_/g, ' ')).join(', ')}. Everything else works.</span>
        </div>
      )}
      <div className="border-0 border-t border-line-soft px-3 py-1.5 text-label text-fg-muted">
        ↑↓ to move, Enter to pick, Esc to close
      </div>
    </div>
  )
}
