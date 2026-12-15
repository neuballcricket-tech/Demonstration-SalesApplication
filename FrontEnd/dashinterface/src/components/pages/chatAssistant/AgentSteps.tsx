import { Check, ChevronRight, Loader2, X } from 'lucide-react'
import { cn } from '../../../lib/cn'
import { stepText, type AgentStep } from './steps'

interface AgentStepsProps {
  steps: AgentStep[]
  /** The reply is still on its way. */
  working: boolean
  /** The tool's label from /assistant/capabilities, for tools without their own wording. */
  label: (name: string) => string
}

function StepLine({ step, label }: { step: AgentStep; label: AgentStepsProps['label'] }) {
  const text = stepText(step, label(step.name))
  return (
    <li className="flex items-center gap-2">
      {step.status === 'running' && <Loader2 aria-hidden="true" size={13} className="shrink-0 animate-spin text-primary" />}
      {step.status === 'ok' && <Check aria-hidden="true" size={13} className="shrink-0 text-success" />}
      {step.status === 'error' && <X aria-hidden="true" size={13} className="shrink-0 text-danger" />}
      <span className={cn(step.status === 'running' && 'ai-shimmer', step.status === 'error' && 'text-danger')}>
        {text}{step.status === 'running' && '…'}
      </span>
    </li>
  )
}

/**
 * What the assistant is doing while it works, as plain lines beside its avatar: each tool call as it runs and
 * when it ends, and "Thinking…" whenever the model itself is working. Afterwards the steps fold into "N steps".
 */
export default function AgentSteps({ steps, working, label }: AgentStepsProps) {
  const running = steps.find(s => s.status === 'running')
  if (working) {
    const now = running ? `${stepText(running, label(running.name))}…` : 'Thinking…'
    return (
      <div role="status" aria-label={now} className="flex flex-col gap-1 py-1 text-control text-fg-muted">
        {steps.length > 0 && (
          <ol className="m-0 flex list-none flex-col gap-1 p-0">
            {steps.map(s => <StepLine key={s.id} step={s} label={label} />)}
          </ol>
        )}
        {!running && <span className="ai-shimmer font-medium">Thinking…</span>}
      </div>
    )
  }
  if (steps.length === 0) return null
  const failed = steps.filter(s => s.status === 'error').length
  return (
    <details className="group text-label text-fg-muted">
      <summary className="inline-flex list-none items-center gap-1 rounded-sm hover:text-fg [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden="true" size={12} className="transition-transform group-open:rotate-90" />
        {steps.length} step{steps.length === 1 ? '' : 's'}
        {failed > 0 && <span className="text-danger">, {failed} failed</span>}
      </summary>
      <ol className="m-0 mt-1 flex list-none flex-col gap-1 p-0 pl-4">
        {steps.map(s => <StepLine key={s.id} step={s} label={label} />)}
      </ol>
    </details>
  )
}
