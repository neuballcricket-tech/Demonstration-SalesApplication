import type { AriaAttributes } from 'react'
import type { HsCodeRecord } from '../../api'
import { ComboBox, type ComboBoxItem } from '../ui'

interface HsCodeComboboxProps {
  items: HsCodeRecord[]
  value: string
  onChange: (value: string) => void
  placeholder?: string
  id?: string
  'aria-labelledby'?: string
  'aria-describedby'?: string
  'aria-invalid'?: AriaAttributes['aria-invalid']
  'aria-required'?: AriaAttributes['aria-required']
  className?: string
  controlSize?: 'sm' | 'md'
}

function toComboBoxItems(items: HsCodeRecord[]): ComboBoxItem[] {
  return items.map(r => ({ value: r.hscode, label: r.hscode, description: r.description }))
}

export default function HsCodeCombobox({ items = [], value, onChange, placeholder = 'e.g. 0902.30', ...rest }: HsCodeComboboxProps) {
  return (
    <ComboBox
      items={toComboBoxItems(items)}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      allowsCustomValue
      menuTrigger="input"
      {...rest}
    />
  )
}
