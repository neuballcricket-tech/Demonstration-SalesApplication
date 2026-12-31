import { useId } from 'react'
import type { QuotationOptionRow } from '../../../api'
import type { LinerRecord } from '../../../types'
import { formatMoney } from '../../../lib/money'
import { Radio, RadioGroup } from '../../ui'
import { HiddenValue } from '../../shared/HiddenValue'
import { isMasked } from '../../../lib/masked'

const rateTypes: Record<string, string> = {
  tariff_rates: 'Tariff',
  fak_rates: 'FAK',
  contracted_rates: 'Contracted',
  special_rate: 'Special',
  vessel_by_vessel_rate: 'Spot',
  nac: 'NAC',
}

interface Props {
  options: QuotationOptionRow[]
  liners: LinerRecord[]
  selected: Record<number, number>
  onSelect: (containerId: number, optionId: number) => void
}

export function QuotationResponseOptions({ options, liners, selected, onSelect }: Props) {
  const id = useId()
  const byContainer = new Map<number | null, QuotationOptionRow[]>()
  for (const option of options) {
    const containerId = option.cont_id ?? null
    const group = byContainer.get(containerId) ?? []
    group.push(option)
    byContainer.set(containerId, group)
  }

  return (
    <div className="grid min-w-0 gap-3">
      {[...byContainer].map(([containerId, group], index) => {
        const [container] = group
        const captionId = `${id}-${index}`
        const equipment = [container.qty, container.container_type].filter(value => value != null).join(' × ')
        const route = [container.origin, container.destination].filter(Boolean).join(' → ')
        return (
          <section key={containerId ?? 'missing'} aria-labelledby={captionId} className="min-w-0 overflow-hidden rounded-card border border-line">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 bg-canvas px-3 py-2 text-control" id={captionId}>
              <strong>{equipment || 'Container details unavailable'}</strong>
              {container.com_type && <span>{container.com_type}</span>}
              {route && <span>{route}</span>}
              {container.description && <small className="basis-full text-fg-muted">{container.description}</small>}
            </div>
            <RadioGroup
              aria-labelledby={captionId}
              value={containerId == null ? '' : String(selected[containerId] ?? '')}
              onChange={optionId => {
                if (containerId != null) onSelect(containerId, Number(optionId))
              }}
              className="overflow-x-auto"
            >
              <table className="w-full border-collapse text-left text-control [&_td]:border-t [&_td]:border-line-soft [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_th]:whitespace-nowrap" aria-labelledby={captionId}>
                <thead>
                  <tr>
                    {['Accept', 'Liner', 'Vessel / Voyage', 'ETD', 'Rate type', 'Quoted rate'].map(label =>
                      <th scope="col" key={label}>{label}</th>,
                    )}
                  </tr>
                </thead>
                <tbody>
                  {group.map((option, optionIndex) => {
                    const { option_id, rate_id, liner_name, lin_id, vessel, voyage, vessel_etd, rate_type } = option
                    const liner = liner_name || liners?.find(entry => entry.lin_id === lin_id)?.name || 'Unavailable'
                    const sailing = [vessel, voyage].filter(Boolean).join(' / ') || 'No sailing specified'
                    const etd = vessel_etd ? new Date(vessel_etd.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-GB', {
                      day: '2-digit', month: 'short', year: 'numeric',
                    }) : '-'
                    const amount = option.final_amt ?? option.amt
                    // the sell price always shows; only a quote with no sell price falls back to the buy price, which may be hidden
                    const hidden = amount == null && isMasked(option, 'amt')
                    const rate = hidden ? 'hidden' : amount == null ? '-' : formatMoney(Number(amount), option.option_currency ?? 'USD')
                    const checked = containerId != null && selected[containerId] === option_id
                    return (
                      <tr key={option_id ?? optionIndex} className={checked ? 'bg-primary-subtle' : undefined}>
                        <td>
                          <Radio value={String(option_id ?? `missing-${optionIndex}`)} isDisabled={!containerId || !option_id || !rate_id}>
                            <span className="sr-only">Accept {liner}, {sailing}, {rate}</span>
                          </Radio>
                        </td>
                        <td>{liner}</td>
                        <td>{sailing}</td>
                        <td>{etd}</td>
                        <td>{rate_type ? rateTypes[rate_type] ?? rate_type.replace(/_/g, ' ') : '-'}</td>
                        <td>{hidden ? <HiddenValue /> : <strong>{rate}</strong>}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </RadioGroup>
          </section>
        )
      })}
    </div>
  )
}
