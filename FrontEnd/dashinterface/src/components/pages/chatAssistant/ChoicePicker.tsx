import { useId, useState } from 'react'
import type { AssistantChoice } from '../../../api/assistant'
import { Button, ComboBox } from '../../ui'

interface ChoicePickerProps {
  choice: AssistantChoice
  /** What the user picked, once they have. */
  answered?: string
  disabled: boolean
  /** Sends the picked option's label as the user's answer. */
  onPick: (label: string) => void
}

/** A question from the assistant with options to pick from: a searchable list for carriers, buttons for short lists.
 * Any other question ('answer') suggests a few answers; the user can type their own in the chat box instead. */
export default function ChoicePicker({ choice, answered, disabled, onPick }: ChoicePickerProps) {
  const [text, setText] = useState('')
  const questionId = useId()
  const items = choice.options.map(o => ({ value: o.label }))
  return (
    <div role="group" aria-labelledby={questionId} className="flex flex-col gap-2 rounded-card border border-line-soft bg-surface px-3.5 py-3">
      <p id={questionId} className="m-0 text-control font-semibold text-fg">{choice.question}</p>
      {answered != null ? (
        <p className="m-0 text-control text-fg-muted">Picked: {answered}</p>
      ) : choice.pick === 'carrier' ? (
        <ComboBox aria-label="Carrier" controlSize="sm" className="max-w-80" placeholder="Type or pick a carrier"
          value={text} onChange={setText} items={items} allowsCustomValue={false} menuTrigger="focus"
          isDisabled={disabled} onPick={onPick} />
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {choice.options.map(o => (
            <Button key={o.value} size="sm" disabled={disabled} onClick={() => onPick(o.label)}>{o.label}</Button>
          ))}
          {choice.pick === 'answer' && !disabled && <span className="text-label text-fg-muted">Or type your own answer.</span>}
        </div>
      )}
    </div>
  )
}
