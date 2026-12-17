import { cn } from '../../../lib/cn'
import { LEGEND, type LegendGroup } from './reviewModel'

const GROUPS: LegendGroup[] = ['Rows', 'Prices', 'Tabs']

/** Every colour and mark the table and tabs use, with its word. Built from the same styles the cells use. */
export function ReviewLegend() {
  return (
    <div role="note" aria-label="Legend" className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-label text-fg-muted">
      {GROUPS.map(group => (
        <span key={group} className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-fg-label">{group}:</span>
          {LEGEND.filter(l => l.group === group).map(l => (
            <span key={l.key} className="flex items-center gap-1">
              {group === 'Rows' && <span aria-hidden="true" className={cn('inline-block h-3.5 w-4 rounded-sm border', l.swatch ?? cn('border-l-4 border-line-soft', l.className))} />}
              {group === 'Tabs'
                ? <span className={cn('rounded-control border px-1.5 font-semibold', l.className)}>{l.icon ? `${l.icon} ` : ''}{l.label}</span>
                : <span className={group === 'Prices' ? l.className : undefined}>{l.icon ? `${l.icon} ` : ''}{l.label}</span>}
            </span>
          ))}
        </span>
      ))}
      <span><span className="font-semibold text-fg-label">Keys:</span> ↑ ↓ move between lines · A approve · X reject · U undo · Enter open</span>
    </div>
  )
}
