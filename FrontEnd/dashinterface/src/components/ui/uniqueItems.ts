import type { ComboBoxItem } from './ComboBox'

/** Drops empty and repeated values, keeping the first of each (ComboBox items are keyed by value). */
export const uniqueItems = (items: ComboBoxItem[]): ComboBoxItem[] => {
  const seen = new Set<string>()
  return items.filter(item => {
    if (!item.value || seen.has(item.value)) return false
    seen.add(item.value)
    return true
  })
}
