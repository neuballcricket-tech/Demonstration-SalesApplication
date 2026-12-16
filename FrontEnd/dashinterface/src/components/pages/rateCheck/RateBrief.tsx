import { resolveLinerName } from '../../../types'
import { FileDown, Ship } from 'lucide-react'
import { RATE_SOURCE_COLORS, type AggregateRate } from '../../../types'
import { COLOR } from '../../ui/tokens'
import { cn } from '../../../lib/cn'
import { BRIEF_DIVIDER, BRIEF_SECTION, BRIEF_ITEM, BRIEF_META } from './constants'
import { BriefRow, MoneyParts } from './components'
import { MR_TAB_LABELS, allInLabel, type ManualRateEntry, type ManualRateTab } from './manualRate'
import { formatMoney } from '../../../lib/money'
import type { RateCheckRenderContext } from './context'
import { ROUTE_RATES_KEY, routeRatesOf } from './pivot'

// ── Render a single manual entry card in the rate brief ──
export function renderManualEntryBrief(ctx: RateCheckRenderContext, e: ManualRateEntry) {
  const { surchargeTypeNames } = ctx
    const typeLabel = MR_TAB_LABELS[e.tab]
    const accent = ({ 'vessel-spot': RATE_SOURCE_COLORS['Spot'], fak: RATE_SOURCE_COLORS['FAK'], special: RATE_SOURCE_COLORS['Special'] } as Record<ManualRateTab, string>)[e.tab] || COLOR.warning
    const surNames = surchargeTypeNames(e)
    return (
      <div key={e.id} className={BRIEF_ITEM}>
        <div className="flex items-center gap-1.5 text-control font-bold text-fg">
          <span className="rounded-control border px-1.5 py-px text-label font-semibold" style={{ background: `${accent}18`, color: accent, borderColor: `${accent}30` }}>{typeLabel}</span>
          {e.liner}
          {e.tab === 'vessel-spot' && e.vesselName && <span className="text-label font-normal text-fg-muted">{e.vesselName}{e.voyage ? ` / ${e.voyage}` : ''}</span>}
        </div>
        {e.scheduleId != null && e.scheduleSummary && (
          <div className="mt-0.5 flex items-center gap-1 text-label text-primary">
            <Ship size={12} aria-hidden="true" /> Linked to: {e.scheduleSummary}
          </div>
        )}
        {e.containers.map((c, ci) => (
          <div key={ci} className={cn('text-label text-fg-label', ci > 0 && 'mt-px')}>
            <MoneyParts label={allInLabel(c, e.surcharges)} /> / {c.containerType}
            {c.tus ? ` · TUs: ${c.tus}` : ''}
            {c.maxWeight ? ` · Wt: ${c.maxWeight}` : ''}
          </div>
        ))}
        {surNames.length > 0 && (
          <div className="mt-0.5 text-label text-fg-muted italic">
            Inclusive of {surNames.join(', ')}
          </div>
        )}
        <div className="mt-px text-label text-fg-label">
          {e.origin || '?'} → {e.destination || '?'}
          {e.tradeLane ? ` · ${e.tradeLane}` : ''}
          {e.serviceLane ? ` · SL: ${e.serviceLane}` : ''}
        </div>
        {(e.validFrom || e.validTo) && (
          <div className="mt-0.5 text-label text-fg-muted">
            Valid: {e.validFrom || '?'} → {e.validTo || '?'}
          </div>
        )}
        {e.freeTime && <div className={BRIEF_META}>Free Days: {e.freeTime}</div>}
        {e.tab === 'vessel-spot' && (e.vesselEta || e.vesselEtd) && (
          <div className={BRIEF_META}>
            {e.vesselEtd ? `ETD: ${e.vesselEtd}` : ''}{e.vesselEta ? `${e.vesselEtd ? ' · ' : ''}ETA: ${e.vesselEta}` : ''}
          </div>
        )}
        {e.tab === 'vessel-spot' && (e.fclOpenDate || e.fclCutDate) && (
          <div className={BRIEF_META}>
            {e.fclOpenDate ? `FCL Open: ${e.fclOpenDate}${e.fclOpenTime ? ` ${e.fclOpenTime}` : ''}` : ''}
            {e.fclCutDate ? `${e.fclOpenDate ? ' · ' : ''}FCL Cut: ${e.fclCutDate}${e.fclCutTime ? ` ${e.fclCutTime}` : ''}` : ''}
          </div>
        )}
        {e.tab === 'special' && (e.commodityType || e.commodityName) && (
          <div className={BRIEF_META}>
            Commodity: {e.commodityType || '?'}{e.commodityName ? ` - ${e.commodityName}` : ''}
          </div>
        )}
        <div className="mt-0.5 flex gap-1.5 text-label">
          {e.isSold && <span className="font-semibold text-success">SOLD</span>}
          {e.isCancelled && <span className="font-semibold text-danger">CANCELLED{e.cancelReason ? `: ${e.cancelReason}` : ''}{e.cancelCharge ? ` · Charge: ${e.cancelCharge} ${e.cancelChargeCurrency}` : ''}</span>}
        </div>
        {e.salesperson && <div className={BRIEF_META}>Sales Contact: {e.salesperson}</div>}
        {e.note && <div className={BRIEF_META}>Note: {e.note}</div>}
        {e.specialRemark && <div className={BRIEF_META}>Analysis Note: {e.specialRemark}</div>}
      </div>
    )
}

// ── Rate Brief Document (shared between edit preview and review screen) ──
export function renderRateBrief(ctx: RateCheckRenderContext) {
  const {
    inquiry, activeEmployee, activeRole, isProcurement, selectedIds, manualEntries, enrichedData, aggregateData,
    selectedAggregateRateIds, dest, custData, hasManualEntries, hasDbSelections, hasAggregateSelections,
    displayRates, linerList,
  } = ctx
    const selectedDbRates = hasDbSelections ? displayRates.filter(r => selectedIds.has(r.id)) : []
    if (!hasDbSelections && !hasManualEntries && !hasAggregateSelections) return null

    // Collect selected aggregate rates with schedule info for the brief
    const aggregateBriefItems: { scheduleName: string; rateType: string; rate: AggregateRate }[] = []
    const briefDataSource = isProcurement ? aggregateData : enrichedData
    if (hasAggregateSelections && briefDataSource) {
      for (const [key, entry] of Object.entries(briefDataSource)) {
        if (key === ROUTE_RATES_KEY || !('schedule' in entry)) continue
        // The response is keyed by position (0, 1, 2...); selection keys use the schedule id
        const schId = entry.schedule.schedule_id
        const schLabel = entry.schedule.liner_name || resolveLinerName(linerList, entry.schedule.lin_id) || entry.schedule.scac || '-'
        const groups = [
          { rateType: 'Tariff', rates: entry.tariff_rates, key: 'tariff_rates' },
          { rateType: 'FAK', rates: entry.fak_rates, key: 'fak_rates' },
          { rateType: 'Special', rates: entry.special_rate, key: 'special_rate' },
          { rateType: 'Vessel by Vessel', rates: entry.vessel_by_vessel_rate, key: 'vessel_by_vessel_rate' },
          ...(entry.nac?.length ? [{ rateType: 'NAC', rates: entry.nac, key: 'nac' }] : []),
          ...(entry.contracted_rates?.length ? [{ rateType: 'Contracted', rates: entry.contracted_rates, key: 'contracted_rates' }] : []),
        ]
        for (const g of groups) {
          for (const r of g.rates) {
            if (selectedAggregateRateIds.has(`${schId}:${g.key}:${r.rate_id}`)) {
              aggregateBriefItems.push({ scheduleName: schLabel, rateType: g.rateType, rate: r })
            }
          }
        }
      }
      // Also collect selected route-level rates
      const routeEntry = routeRatesOf(briefDataSource)
      if (routeEntry) {
        const routeGroups = [
          { rateType: 'Tariff', rates: routeEntry.tariff_rates ?? [], key: 'tariff_rates' },
          { rateType: 'FAK', rates: routeEntry.fak_rates ?? [], key: 'fak_rates' },
          { rateType: 'Special', rates: routeEntry.special_rate ?? [], key: 'special_rate' },
          { rateType: 'Vessel by Vessel', rates: routeEntry.vessel_by_vessel_rate ?? [], key: 'vessel_by_vessel_rate' },
          { rateType: 'NAC', rates: routeEntry.nac ?? [], key: 'nac' },
          { rateType: 'Contracted', rates: routeEntry.contracted_rates ?? [], key: 'contracted_rates' },
        ]
        for (const g of routeGroups) {
          for (const r of g.rates) {
            if (selectedAggregateRateIds.has(`${ROUTE_RATES_KEY}:${g.key}:${r.rate_id}`)) {
              aggregateBriefItems.push({ scheduleName: resolveLinerName(linerList, r.lin_id) ?? (r.lin_id == null ? 'Unknown liner' : `Liner #${r.lin_id}`), rateType: g.rateType, rate: r })
            }
          }
        }
      }
    }

    return (
      <div className="rounded-card border border-line bg-canvas p-3.5">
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
                    <span className="text-fg-label"> — {c.commodityName || c.commodityType}</span>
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

          {/* DB Rates section */}
          {selectedDbRates.length > 0 && <>
            <div className={BRIEF_DIVIDER} />
            <div className={BRIEF_SECTION}>{isProcurement ? 'Database Rates' : 'Selected Rates'}</div>
            {selectedDbRates.map(r => (
              <div key={r.id} className={BRIEF_ITEM}>
                <div className="text-control font-bold text-fg">{r.liner_name || 'N/A'} <span className="font-normal text-fg-muted">({r.source_type})</span></div>
                <div className="text-label text-fg-label">
                  <span className="whitespace-nowrap">{formatMoney(r.rate ?? 0, r.currency)}</span> / {r.container_type || 'N/A'}
                  {r.trade_lane && ` · ${r.trade_lane}`}
                </div>
                <div className="text-label text-fg-muted">
                  Valid: {r.valid_from || '?'} → {r.valid_to || '?'}
                  {r.vessel_name && ` · ${r.vessel_name}`}
                </div>
              </div>
            ))}
          </>}

          {/* Manual entries section */}
          {manualEntries.length > 0 && <>
            <div className={BRIEF_DIVIDER} />
            <div className={BRIEF_SECTION}>Manual Rates ({manualEntries.length})</div>
            {manualEntries.map(e => renderManualEntryBrief(ctx, e))}
          </>}

          {/* Schedule-matched rates section */}
          {aggregateBriefItems.length > 0 && <>
            <div className={BRIEF_DIVIDER} />
            <div className={BRIEF_SECTION}>Schedules ({aggregateBriefItems.length})</div>
            {aggregateBriefItems.map(item => (
              <div key={`${item.rateType}:${item.rate.rate_id}`} className={BRIEF_ITEM}>
                <div className="text-control font-bold text-fg">
                  {item.scheduleName} <span className="font-normal text-fg-muted">({item.rateType})</span>
                </div>
                <div className="text-label text-fg-label">
                  <span className="whitespace-nowrap">{formatMoney(item.rate.rate, item.rate.currency)}</span> / {item.rate.container_type}
                </div>
                <div className="text-label text-fg-muted">
                  Valid: {item.rate.valid_from || '?'} → {item.rate.valid_to || '?'}
                  {item.rate.transit && ` · Transit: ${item.rate.transit}`}
                </div>
              </div>
            ))}
          </>}

          <div className={BRIEF_DIVIDER} />
          <BriefRow label="Prepared by:">{activeEmployee.name} ({activeRole})</BriefRow>
          <BriefRow label="Date:">{new Date().toISOString().slice(0, 10)}</BriefRow>
        </div>
      </div>
    )
}
