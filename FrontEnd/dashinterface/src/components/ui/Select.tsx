import { Check, ChevronDown } from 'lucide-react'
import { useId, type AriaAttributes, type CSSProperties } from 'react'
import {
  Button,
  Header,
  Label,
  ListBox,
  ListBoxItem,
  ListBoxSection,
  Popover,
  Select as AriaSelect,
  SelectValue,
} from 'react-aria-components'
import { cn } from '../../lib/cn'
import { control, controlModifier, labelClass } from './controlStyles'

export type Option = { value: string; label: string; disabled?: boolean }
export type OptionGroup = { label: string; options: Option[] }

export interface SelectProps {
  /** `''` means no selection. */
  value: string
  onChange: (value: string) => void
  /**
   * Include an option with `value: ''` (e.g. "All" or "- None -") to let users pick the empty value again.
   * Without one, `''` shows the `placeholder` and cannot be re-selected.
   * A repeated value is listed once, with its first option (across groups).
   */
  options: Array<Option | OptionGroup>
  /** Shown for `''`. Defaults to `'- Select -'`. */
  placeholder?: string
  label?: string
  'aria-label'?: string
  'aria-labelledby'?: string
  'aria-describedby'?: string
  'aria-invalid'?: AriaAttributes['aria-invalid']
  /** Told to screen readers as the trigger's description (a button cannot have aria-required). No validation. */
  'aria-required'?: AriaAttributes['aria-required']
  isDisabled?: boolean
  isInvalid?: boolean
  isRequired?: boolean
  controlSize?: 'sm' | 'md'
  /** Lands on the trigger button, so a `<label htmlFor>` (e.g. from `Field`) points at it. */
  id?: string
  name?: string
  /** Applied to the root element, so width/flex classes size the whole control. */
  className?: string
  style?: CSSProperties
}

// RAC cannot use '' as an item key, so an empty-value option is keyed by this sentinel internally.
const EMPTY_KEY = '__ui-select-empty__'
const toKey = (value: string) => (value === '' ? EMPTY_KEY : value)

const isGroup = (o: Option | OptionGroup): o is OptionGroup => 'options' in o

/** Keeps the first option of each value, as React Aria needs unique item keys. A group left with no option is dropped. */
function dropRepeated(options: Array<Option | OptionGroup>) {
  const seen = new Set<string>()
  const isFirst = (o: Option) => !seen.has(o.value) && seen.add(o.value)
  const out: Array<Option | OptionGroup> = []
  for (const o of options) {
    if (!isGroup(o)) {
      if (isFirst(o)) out.push(o)
      continue
    }
    const kept = o.options.filter(isFirst)
    if (kept.length > 0) out.push({ ...o, options: kept })
  }
  return out
}

const itemClass =
  'flex items-center justify-between gap-2 rounded-option px-2 py-1.5 text-control text-fg focus:bg-primary-subtle disabled:text-fg-muted selected:font-semibold'

function Item({ option }: { option: Option }) {
  return (
    <ListBoxItem id={toKey(option.value)} textValue={option.label} isDisabled={option.disabled} className={itemClass}>
      {({ isSelected }) => (
        <>
          <span className="truncate">{option.label}</span>
          {isSelected && <Check size={16} aria-hidden="true" className="shrink-0 text-primary" />}
        </>
      )}
    </ListBoxItem>
  )
}

export function Select({
  value,
  onChange,
  options,
  placeholder = '- Select -',
  label,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  'aria-invalid': ariaInvalid,
  'aria-required': ariaRequired,
  isDisabled,
  isInvalid,
  isRequired,
  controlSize = 'md',
  id,
  name,
  className,
  style,
}: SelectProps) {
  const known = options.some((o) => (isGroup(o) ? o.options.some((x) => x.value === value) : o.value === value))
  // A value that matches no option (e.g. legacy data) is shown as raw text; it is never rewritten.
  const unknown = value !== '' && !known
  const requiredId = useId()
  const required = ariaRequired === true || ariaRequired === 'true'

  return (
    <AriaSelect
      value={known ? toKey(value) : null}
      onChange={(key) => {
        if (key !== null) onChange(key === EMPTY_KEY ? '' : String(key))
      }}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledby}
      aria-describedby={[ariaDescribedby, required && requiredId].filter(Boolean).join(' ') || undefined}
      isDisabled={isDisabled}
      isInvalid={isInvalid || ariaInvalid === true || ariaInvalid === 'true'}
      isRequired={isRequired}
      name={name}
      className={cn('group flex flex-col gap-1', className)}
      style={style}
    >
      {label && <Label className={labelClass}>{label}</Label>}
      <Button
        id={id}
        className={cn(
          'ui-control',
          controlModifier(controlSize),
          control({ controlSize }),
          'flex items-center justify-between gap-2 text-left group-data-invalid:border-danger group-data-invalid:focus-visible:border-danger',
        )}
      >
        <SelectValue className={({ isPlaceholder }) => cn('truncate', isPlaceholder && !unknown && 'text-fg-muted')}>
          {({ defaultChildren }) => (unknown ? value : defaultChildren)}
        </SelectValue>
        <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-fg-muted" />
      </Button>
      {required && <span id={requiredId} hidden>Required</span>}
      <Popover
        placement="bottom start"
        className="w-(--trigger-width) rounded-card border border-line-popover bg-surface shadow-popover"
      >
        <ListBox className="max-h-70 overflow-auto p-1">
          {dropRepeated(options).map((o, i) =>
            isGroup(o) ? (
              <ListBoxSection key={`group-${i}`}>
                <Header className="px-2 py-1 text-label font-semibold text-fg-muted">{o.label}</Header>
                {o.options.map((x) => (
                  <Item key={x.value} option={x} />
                ))}
              </ListBoxSection>
            ) : (
              <Item key={o.value} option={o} />
            ),
          )}
        </ListBox>
      </Popover>
    </AriaSelect>
  )
}
