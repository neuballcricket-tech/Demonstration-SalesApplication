import { useRef, type KeyboardEvent } from 'react'
import type { RateUploadReview } from '../../../api'
import { cn } from '../../../lib/cn'
import { PILL_STYLE, SHEET_PANEL_ID, sheetPill, sheetTabId } from './reviewModel'

interface SheetTabsProps {
  review: RateUploadReview
  selected: number
  onSelect: (sheetId: number) => void
}

/** One tab per Excel sheet, in workbook order, with what is left on it. ←/→ move between tabs. */
export function SheetTabs({ review, selected, onSelect }: SheetTabsProps) {
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const sheets = [...review.sheets].sort((a, b) => a.sheet_index - b.sheet_index)

  const onKeyDown = (e: KeyboardEvent, i: number) => {
    const n = sheets.length
    const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n
      : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null
    if (to == null) return
    e.preventDefault()
    onSelect(sheets[to].sheet_id)
    tabs.current[to]?.focus()
  }

  return (
    <div role="tablist" aria-label="Sheets" className="flex flex-wrap gap-1.5">
      {sheets.map((s, i) => {
        const pill = sheetPill(review, s)
        const on = s.sheet_id === selected
        return (
          <button key={s.sheet_id} ref={el => { tabs.current[i] = el }} type="button" role="tab" id={sheetTabId(s.sheet_id)}
            aria-selected={on} aria-controls={SHEET_PANEL_ID} tabIndex={on ? 0 : -1}
            onClick={() => onSelect(s.sheet_id)} onKeyDown={e => onKeyDown(e, i)}
            className={cn('flex items-center gap-2 rounded-control border px-2.5 py-1.5 text-control transition-colors',
              on ? 'border-primary bg-surface font-semibold text-fg shadow-[inset_0_-2px_0_var(--color-primary)]'
                : 'border-line-soft bg-canvas text-fg-label hover:bg-surface-hover')}>
            <span>{s.sheet_name.trim()}</span>
            <span className={cn('rounded-control border px-1.5 text-label font-semibold', PILL_STYLE[pill.kind].className)}>
              {pill.text}<span className="sr-only">, {PILL_STYLE[pill.kind].label}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
