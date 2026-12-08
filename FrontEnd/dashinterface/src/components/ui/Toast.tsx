import type { MouseEvent } from 'react'
import { X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { Button } from './Button'

export interface ToastMessage {
  message: string
  /** A button after the message, e.g. "Open booking". Clicking it also closes the toast. */
  action?: { label: string; onClick: () => void }
  /** Red, announced at once (role="alert"), and has a Dismiss button. */
  isError?: boolean
}

export interface ToastProps {
  /** The toast on screen, or null. The owner keeps the state and any timer. */
  toast: ToastMessage | null
  /** Called after the action runs, and by the Dismiss button. */
  onDismiss: () => void
}

const TOAST_BOX = 'pointer-events-auto flex items-center gap-2.5 rounded-card px-4 py-2.5 text-control font-semibold shadow-popover'

// A button here goes away when clicked, so a click must not take focus from an open dialog (Escape would then do nothing)
const keepFocus = (e: MouseEvent) => e.preventDefault()

export function Toast({ toast, onDismiss }: ToastProps) {
  const body = toast && (
    <div className={cn(TOAST_BOX, toast.isError ? 'border border-danger-line bg-danger-bg text-danger' : 'bg-primary-strong text-white')}>
      {toast.message}
      {toast.action && (
        <button
          type="button"
          className={cn('border-none bg-transparent p-0 font-bold whitespace-nowrap underline', toast.isError ? 'text-primary' : 'text-accent-on-dark')}
          onMouseDown={keepFocus}
          onClick={() => { toast.action!.onClick(); onDismiss() }}
        >
          {toast.action.label} &rarr;
        </button>
      )}
      {toast.isError && (
        <Button
          variant="ghost"
          size="sm"
          aria-label="Dismiss"
          icon={<X size={14} aria-hidden="true" />}
          className="-my-1 -mr-2 w-7 px-0 text-danger hover:bg-danger-line"
          onMouseDown={keepFocus}
          onClick={onDismiss}
        />
      )}
    </div>
  )

  // The status region stays mounted so a new message is announced; an error is announced when its alert is inserted.
  // Top layer: React Aria makes the page inert while a dialog is open; this keeps toasts announced and clickable.
  return (
    <div data-react-aria-top-layer="true" className="pointer-events-none fixed bottom-6 left-1/2 z-(--z-toast) -translate-x-1/2 print:hidden">
      <div role="status" aria-live="polite" aria-atomic="true">{toast && !toast.isError && body}</div>
      {toast?.isError && <div role="alert">{body}</div>}
    </div>
  )
}
