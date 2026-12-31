import { Tooltip } from '../ui'

const HIDDEN_CLASS = 'border-b border-dotted border-fg-muted italic text-fg-muted'

/**
 * A value the server hid from this user. Shown as "Hidden", never as 0 or empty, with the reason on hover or focus.
 */
export function HiddenValue({ hint = "You don't have access to this" }: { hint?: string }) {
  return (
    <Tooltip content={hint}>
      <span tabIndex={0} className={HIDDEN_CLASS}>Hidden</span>
    </Tooltip>
  )
}
