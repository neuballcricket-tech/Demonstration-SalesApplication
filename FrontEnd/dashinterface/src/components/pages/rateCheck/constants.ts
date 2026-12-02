import { COMMODITY_TYPES, CONTAINER_TYPE_LABELS } from '../../../types'
import type { ComboBoxItem, Option } from '../../ui'
import { MR_VESSEL_CONTAINER_TYPES, SURCHARGE_TYPES } from './manualRate'

// ---- Rate brief document pieces ----

export const BRIEF_DIVIDER = 'my-2 border-t border-line'
export const BRIEF_SECTION = 'mb-1 text-label font-bold tracking-label text-fg-muted uppercase'
export const BRIEF_ITEM = 'border-0 border-b border-dashed border-line py-1.5'
export const BRIEF_META = 'mt-px text-label text-fg-muted'

// ---- Inquiry details panel (left column of the rate options and manual entry views) ----

export const DETAIL_LABEL = 'mb-0.5 text-label text-fg-muted'
export const DETAIL_VALUE = 'text-control font-semibold text-fg'
export const DETAIL_META = 'mt-px text-label text-fg-label'
export const NOTICE_BOX = 'rounded-card border border-line-soft bg-canvas p-3.5 text-center text-control text-fg-muted'
export const FALLBACK_GRID = 'grid min-w-[560px] grid-cols-[minmax(0,1fr)_100px_80px_80px_70px_90px]'

// ---- Manual rate entry pieces ----

export const SELECTED_TOGGLE = 'border-primary bg-primary text-white hover:bg-primary-hover'
export const READ_ONLY = 'bg-canvas text-fg-muted'
// The header and the rows are separate grids, so no track may depend on its content. Below 446px of room the tracks
// follow what the values need instead (with px-1 on the inputs).
export const CONTAINER_GRID = 'grid grid-cols-[minmax(0,1.1fr)_minmax(0,0.7fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,0.8fr)_32px] gap-2 @max-[446px]:grid-cols-[minmax(0,84fr)_minmax(0,34fr)_minmax(0,70fr)_minmax(0,49fr)_minmax(0,69fr)_32px] @max-[446px]:gap-1'
export const SIDEBAR_HEAD = 'mb-1.5 text-label font-bold tracking-label text-fg-muted uppercase'
export const TYPE_PILL = 'rounded-control border px-1.5 py-px text-label font-semibold'

const toOptions = (values: readonly string[]): Option[] => values.map(value => ({ value, label: value }))
export const RATE_CURRENCY_OPTIONS = toOptions(['USD', 'EUR', 'GBP', 'LKR', 'CNY', 'JPY', 'SGD'])
export const CURRENCY_OPTIONS = toOptions(['USD', 'EUR', 'GBP', 'LKR', 'CNY'])
export const CONTAINER_TYPE_OPTIONS: Option[] = MR_VESSEL_CONTAINER_TYPES.map(c => ({ value: c, label: CONTAINER_TYPE_LABELS[c as keyof typeof CONTAINER_TYPE_LABELS] ?? c }))
export const SURCHARGE_ITEMS: ComboBoxItem[] = SURCHARGE_TYPES.map(value => ({ value }))
export const COMMODITY_ITEMS: ComboBoxItem[] = COMMODITY_TYPES.map(value => ({ value }))
