import type { AriaAttributes } from 'react'
import type { PackageTypeRecord } from '../../api'
import { ComboBox, type ComboBoxItem } from '../ui'

interface PackageTypeComboboxProps {
  items: PackageTypeRecord[]
  value: string
  onChange: (value: string) => void
  /** Called with the picked item's value after onChange — useful for syncing related fields. */
  onPick?: (value: string) => void
  placeholder?: string
  id?: string
  'aria-label'?: string
  'aria-labelledby'?: string
  'aria-describedby'?: string
  'aria-invalid'?: AriaAttributes['aria-invalid']
  'aria-required'?: AriaAttributes['aria-required']
  className?: string
  controlSize?: 'sm' | 'md'
}

function toComboBoxItems(items: PackageTypeRecord[]): ComboBoxItem[] {
  return items.map(r => ({ value: r.Code, label: r.standardName, description: r.description }))
}

export default function PackageTypeCombobox({ items = [], value, onChange, onPick, placeholder = 'e.g. Carton', ...rest }: PackageTypeComboboxProps) {
  return (
    <ComboBox
      items={toComboBoxItems(items)}
      value={value}
      onChange={onChange}
      onPick={onPick}
      placeholder={placeholder}
      allowsCustomValue
      menuTrigger="input"
      {...rest}
    />
  )
}
