import type { UploadReviewRow } from '../../../api'
import { cn } from '../../../lib/cn'
import { Badge } from '../../ui'
import { attention, differences, isCurrencyChange, money, type RouteLine, type Shared } from './reviewModel'

const TH = 'border-0 border-b border-line bg-canvas px-3 py-2 text-left text-label font-semibold tracking-label text-fg-label uppercase'

const place = (text: string | null, code: string | null) => text ?? code ?? '?'

/** The accessible name of a price: route, container, price, and whether it is left out. */
function priceLabel(r: UploadReviewRow, line: RouteLine, container: string) {
  const value = r.rate == null ? (r.rate_raw ?? '-') : money(r.rate)
  return `${place(line.originText, line.origin)} to ${place(line.destinationText, line.destination)}, ${container}: ${value}`
    + (r.decision === 'exclude' ? ' (left out)' : '')
}

function ChangePill({ r }: { r: UploadReviewRow }) {
  if (isCurrencyChange(r)) return <Badge tone="warning">currency</Badge>
  if (r.change_kind === 'new' || r.change_kind === 'no_baseline') return <Badge tone="info">new</Badge>
  if (r.change_kind === 'changed' && r.delta != null && r.delta !== 0) {
    return <Badge tone="warning">{r.delta > 0 ? '▲' : '▼'} {money(Math.abs(r.delta))}</Badge>
  }
  return null
}

function Price({ r, line, container, shared, disabled, onOpen }: {
  r: UploadReviewRow; line: RouteLine; container: string; shared: Shared; disabled: boolean; onOpen: (r: UploadReviewRow) => void
}) {
  const out = r.decision === 'exclude'
  const currencyChange = isCurrencyChange(r)
  const extra = differences(r, shared)
  // A currency change always names the currency, even when it matches the rest
  if (currencyChange && r.currency && !extra.includes(r.currency)) extra.push(r.currency)
  return (
    <button type="button" aria-label={priceLabel(r, line, container)} disabled={disabled} onClick={() => onOpen(r)}
      className={cn('flex w-full flex-col items-end gap-0.5 rounded-control px-1.5 py-1 text-right transition-colors hover:bg-surface-hover',
        'disabled:cursor-default disabled:hover:bg-transparent', out && 'opacity-50')}>
      <span className="flex items-center gap-1.5">
        {r.change_kind === 'changed' && r.prev_rate != null && !out && !currencyChange && (
          <span className="text-label text-fg-muted line-through">{money(r.prev_rate)}</span>
        )}
        <span className={cn('text-body font-bold text-fg', out && 'line-through')}>
          {r.rate == null ? <span className="text-danger">{r.rate_raw ?? '-'}</span> : money(r.rate)}
        </span>
        {!out && <ChangePill r={r} />}
      </span>
      {attention(r).map((f, i) => f.severity === 'block'
        ? <Badge key={`${f.code}-${i}`} tone="danger">{f.message}</Badge>
        : <span key={`${f.code}-${i}`} className="text-label text-warning-fg">{f.message}</span>)}
      {extra.map(text => <span key={text} className="text-label text-fg-muted">{text}</span>)}
      {out && <span className="text-label text-fg-muted">left out</span>}
    </button>
  )
}

/** One sheet's rates: a line per route, a column per container type. */
export function RouteGrid({ name, lines, columns, shared, disabled = false, onOpen }: {
  name: string; lines: RouteLine[]; columns: string[]; shared: Shared; disabled?: boolean; onOpen: (r: UploadReviewRow) => void
}) {
  return (
    <div className="overflow-x-auto rounded-card border border-line-soft bg-surface">
      <table aria-label={`Rates on ${name}`} className="w-full border-collapse">
        <thead>
          <tr>
            <th className={TH}>Route</th>
            {columns.map(c => <th key={c} className={cn(TH, 'w-40 text-right')}>{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {lines.map(line => (
            <tr key={line.key} className="border-0 border-b border-line-soft last:border-b-0">
              <td className={cn('px-3 py-2.5 align-top', line.needsLook && 'shadow-[inset_3px_0_0_var(--color-warning)]')}>
                <div className="text-control font-semibold text-fg">
                  {place(line.originText, line.origin)} → {place(line.destinationText, line.destination)}
                </div>
                <div className="text-label text-fg-muted">
                  {line.origin ?? 'no code'} → {line.destination ?? 'no code'}{line.via ? ` · ${line.via}` : ''}
                </div>
              </td>
              {columns.map(c => (
                <td key={c} className="px-2 py-1.5 align-top">
                  {line.cells[c]?.length
                    ? <div className="flex flex-col gap-1">
                        {line.cells[c].map(r => <Price key={r.row_id} r={r} line={line} container={c} shared={shared} disabled={disabled} onOpen={onOpen} />)}
                      </div>
                    : <div className="px-1.5 py-1 text-right text-fg-muted">–</div>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
