import { X } from 'lucide-react'
import { Button, Tooltip } from '../../ui'

/** Icon-only "Remove" button. The tooltip is left off while disabled: a disabled button cannot be focused or hovered. */
export function RemoveButton({ label, size = 'md', disabled, onClick }: { label: string; size?: 'sm' | 'md'; disabled?: boolean; onClick: () => void }) {
  const button = (
    <Button variant="ghost" size={size} className={size === 'sm' ? 'w-7 px-0' : 'w-8 px-0'} icon={<X size={14} aria-hidden="true" />} aria-label={label} disabled={disabled} onClick={onClick} />
  )
  return disabled ? button : <Tooltip content="Remove">{button}</Tooltip>
}
