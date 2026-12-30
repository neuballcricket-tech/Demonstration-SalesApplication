import type { AdhocRateFields } from '../../../api'
import { Tooltip } from '../../ui'
import { formatMoney } from '../../../lib/money'

/** Compact summary of saved adhoc rates for a schedule row. */
export function AdhocRateSummary({ rates }: { rates: Pick<AdhocRateFields, 'rate' | 'container_type'>[] }) {
  if (rates.length === 0) return <span className="text-fg-muted">-</span>
  if (rates.length <= 2) {
    return (
      <div className="flex flex-col items-center gap-0.5">
        {rates.map((r, i) => (
          <span key={i} className="font-semibold whitespace-nowrap text-success">
            {r.container_type ?? '?'}: {formatMoney(r.rate, 'USD')}
          </span>
        ))}
      </div>
    )
  }
  // 3+ rates: show count with tooltip-style title
  const title = rates.map(r => `${r.container_type ?? '?'}: ${formatMoney(r.rate, 'USD')}`).join('\n')
  return (
    <Tooltip content={<span className="whitespace-pre-line">{title}</span>}>
      <span className="cursor-default font-semibold text-success">{rates.length} rates</span>
    </Tooltip>
  )
}
