import { FileDown } from 'lucide-react'
import { BRIEF_DIVIDER, BRIEF_SECTION } from './constants'
import { BriefRow } from './components'
import { MR_TAB_LABELS, allInLabel } from './manualRate'
import { formatMoney } from '../../../lib/money'
import type { RateCheckRenderContext } from './context'

interface ComparisonRow {
  id: string
  liner: string
  type: string
  container: string
  amount: string
  route: string
  service: string
  dates: string
  validity: string
  terms?: string
  remark?: string
}

function comparisonRows(ctx: RateCheckRenderContext) {
  const rows: ComparisonRow[] = []
  const route = (from?: string | null, to?: string | null) =>
    `${from || ctx.inquiry.origin} → ${to || ctx.dest}`
  const validity = (from?: string | null, to?: string | null) =>
    from || to ? `${from || '?'} → ${to || '?'}` : '-'
  const dates = (etd?: string | null, eta?: string | null) =>
    [etd && 'ETD ' + etd.slice(0, 10), eta && 'ETA ' + eta.slice(0, 10)].filter(Boolean).join(' · ')

  for (const r of ctx.displayRates) {
    if (!ctx.selectedIds.has(r.id)) continue
    rows.push({
      id: r.id, liner: r.liner_name || '-', type: r.source_type, container: r.container_type || '-',
      amount: r.rate == null ? '-' : formatMoney(r.rate, r.currency),
      route: route(r.origin, r.destination), service: [r.vessel_name, r.trade_lane].filter(Boolean).join(' · '),
      dates: dates(r.departure_date), validity: validity(r.valid_from, r.valid_to),
      remark: r.remark || undefined,
    })
  }

  const pivot = ctx.isProcurement ? ctx.aggregatePivot : ctx.enrichedPivot
  for (const row of pivot.rows) {
    for (const [type, containers] of Object.entries(row.rates)) {
      for (const [container, cells] of Object.entries(containers)) {
        for (const cell of cells) {
          const id = `${row.scheduleId}:${cell.rateTypeKey}:${cell.rateId}`
          if (!ctx.selectedAggregateRateIds.has(id)) continue
          rows.push({
            id, liner: row.linerName || '-', type, container,
            amount: formatMoney(cell.rate, cell.currency), route: route(row.origin, row.destination),
            service: [row.vesselName, row.voyageNumber].filter(Boolean).join(' / '),
            dates: dates(row.etd, row.eta), validity: validity(cell.validFrom, cell.validTo),
            terms: [cell.transit && 'Transit ' + cell.transit, cell.freeTime && 'Free time ' + cell.freeTime].filter(Boolean).join(' · '),
            remark: cell.note || undefined,
          })
        }
      }
    }
  }

  for (const e of ctx.manualEntries) {
    e.containers.forEach((c, i) => rows.push({
      id: `manual:${e.id}:${i}`, liner: e.liner, type: MR_TAB_LABELS[e.tab] + ' · Manual',
      container: c.containerType, amount: allInLabel(c, e.surcharges),
      route: route(e.origin, e.destination), service: e.scheduleSummary || e.vesselName || e.tradeLane || '',
      dates: dates(e.vesselEtd, e.vesselEta), validity: validity(e.validFrom, e.validTo),
      terms: [e.isCancelled && 'Cancelled', e.isSold && 'Sold', e.freeTime && 'Free days ' + e.freeTime].filter(Boolean).join(' · '),
      remark: e.note || e.specialRemark || undefined,
    }))
  }
  return rows.sort((a, b) => a.route.localeCompare(b.route) || a.container.localeCompare(b.container))
}

export function renderRateBrief(ctx: RateCheckRenderContext) {
    const { inquiry, activeEmployee, activeRole, isProcurement, dest, custData } = ctx
    const rows = comparisonRows(ctx)
    if (!rows.length) return null

    return (
      <div className="min-w-0 rounded-card border border-line bg-canvas p-3.5">
        <div className="mb-2.5 flex items-center gap-1.5">
          <FileDown size={14} aria-hidden="true" className={isProcurement ? 'text-warning' : 'text-primary'} />
          <span className="text-control font-bold text-fg">Rate Brief</span>
        </div>
        <div className="rounded-card border border-line bg-surface p-4 text-control text-fg-label">
          <div className="text-body font-extrabold tracking-label text-fg">RATE BRIEF</div>
          <div className="mb-1 text-label text-fg-muted">ABC Logistics (Pvt) Ltd</div>
          <div className={BRIEF_DIVIDER} />
          <div className={BRIEF_SECTION}>Customer</div>
          <BriefRow label="Name:">{inquiry.customer_name}</BriefRow>
          <BriefRow label="Tier:">{custData?.tier ?? 'N/A'}</BriefRow>
          <BriefRow label="Location:">{custData?.location ?? 'N/A'}</BriefRow>
          <div className={BRIEF_DIVIDER} />
          <div className={BRIEF_SECTION}>Inquiry</div>
          <BriefRow label="Ref:">{inquiry.id}</BriefRow>
          <BriefRow label="Origin:">{inquiry.origin}</BriefRow>
          {inquiry.containers && inquiry.containers.length > 1 ? (
            <div className="mt-1">
              <div className="mb-0.5 text-label font-semibold text-fg-muted">Shipments</div>
              {inquiry.containers.map((c, i) => (
                <div key={i} className="py-0.5 text-control text-fg">
                  <span className="font-semibold">{c.quantity}x {c.containerType}</span>
                  <span className="text-fg-muted"> → </span>
                  <span className="font-semibold">{c.destination || dest}</span>
                  {(c.commodityName || c.commodityType) && (
                    <span className="text-fg-label"> - {c.commodityName || c.commodityType}</span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <>
              <BriefRow label="Route:">{inquiry.origin} → {dest}</BriefRow>
              {inquiry.request && <BriefRow label="Request:">{inquiry.request}</BriefRow>}
            </>
          )}
          <BriefRow label="Channel:">{inquiry.channel}</BriefRow>

          <div className={BRIEF_DIVIDER} />
          <div className={BRIEF_SECTION}>Rate comparison ({rows.length})</div>
          <div className="overflow-x-auto rounded-card border border-line" tabIndex={0}>
            <table aria-label="Rate comparison" className="w-full text-left text-control">
              <thead className="bg-canvas text-label text-fg-muted">
                <tr>
                  <th scope="col" className="sticky left-0 bg-canvas p-3">Liner / Type</th>
                  <th scope="col" className="p-3">Container</th>
                  <th scope="col" className="p-3 text-right">Rate</th>
                  <th scope="col" className="p-3">Route / Sailing</th>
                  <th scope="col" className="p-3">Validity / Terms</th>
                  <th scope="col" className="p-3">Remark</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id} className="group border-t border-line-soft align-top hover:bg-primary-subtle">
                    <th scope="row" className="sticky left-0 bg-surface p-3 text-fg group-hover:bg-primary-subtle">
                      {r.liner}
                      <div className="text-label font-normal text-fg-muted">{r.type}</div>
                    </th>
                    <td className="p-3">{r.container}</td>
                    <td className="p-3 text-right font-bold whitespace-nowrap text-fg tabular-nums">{r.amount}</td>
                    <td className="min-w-44 p-3">
                      {r.route}
                      <div className="text-label text-fg-muted">{r.service}</div>
                      <div className="text-label tabular-nums">{r.dates}</div>
                    </td>
                    <td className="p-3">
                      <div className="whitespace-nowrap tabular-nums">{r.validity}</div>
                      <div className="text-label text-fg-muted">{r.terms}</div>
                    </td>
                    <td className="p-3 text-label text-fg-muted">{r.remark}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={BRIEF_DIVIDER} />
          <BriefRow label="Prepared by:">{activeEmployee.name} ({activeRole})</BriefRow>
          <BriefRow label="Date:">{new Date().toISOString().slice(0, 10)}</BriefRow>
        </div>
      </div>
    )
}
