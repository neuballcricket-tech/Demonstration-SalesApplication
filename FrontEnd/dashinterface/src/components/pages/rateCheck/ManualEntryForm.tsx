import { Plus, Ship } from 'lucide-react'
import { Button, Checkbox, ComboBox, DatePicker, Field, Input, NumberInput, Select, TimeField } from '../../ui'
import PortCombobox from '../../shared/PortCombobox'
import { cn } from '../../../lib/cn'
import {
  SELECTED_TOGGLE, READ_ONLY, CONTAINER_GRID,
  RATE_CURRENCY_OPTIONS, CURRENCY_OPTIONS, CONTAINER_TYPE_OPTIONS, SURCHARGE_ITEMS, COMMODITY_ITEMS,
} from './constants'
import { SectionTitle, ColumnLabel, RemoveButton } from './components'
import { MR_TAB_LABELS, type ManualRateTab } from './manualRate'
import type { RateCheckRenderContext } from './context'

// The manual rate entry form (centre column of the manual entry screen).
export function renderManualEntryForm(ctx: RateCheckRenderContext) {
  const {
    inquiry, sidebarOpen, mrTab, setMrTab, mrLiner, setMrLiner, mrLinerOther, setMrLinerOther, mrTradeLaneId,
    setMrTradeLaneId, mrOrigin, setMrOrigin, mrDestination, setMrDestination, mrServiceLane, setMrServiceLane,
    mrSalesperson, setMrSalesperson, mrContainers, updateMrContainer, addMrContainer, removeMrContainer,
    mrValidFrom, setMrValidFrom, mrValidTo, setMrValidTo, mrNote, setMrNote, mrSpecialRemark, setMrSpecialRemark,
    mrFreeTime, setMrFreeTime, mrIsSold, setMrIsSold, mrVesselName, setMrVesselName, mrVoyage, setMrVoyage,
    mrVesselEta, setMrVesselEta, mrVesselEtd, setMrVesselEtd, mrFclOpenDate, setMrFclOpenDate, mrFclOpenTime,
    setMrFclOpenTime, mrFclCutDate, setMrFclCutDate, mrFclCutTime, setMrFclCutTime, mrIsCancelled,
    setMrIsCancelled, mrCancelReason, setMrCancelReason, mrCancelCharge, setMrCancelCharge,
    mrCancelChargeCurrency, setMrCancelChargeCurrency, mrCommodityType, setMrCommodityType, mrCommodityName,
    setMrCommodityName, mrSurcharges, setMrSurcharges, linkedSchedule, setLinkedSchedule, canAddEntry,
    addEntryToBrief, preferredLinerOptions, linerItems, tradeLaneOptions, tradeLanePlaceholder, serviceLaneItems,
    salesContactOptions,
  } = ctx
  return (
            <div className={cn('min-w-0 flex-1', sidebarOpen && 'pr-6 max-[1360px]:pr-0')}>
              <div className="flex flex-col gap-4">

                {/* Schedule-linked banner (Path 3) */}
                {linkedSchedule && (
                  <div className="flex items-center justify-between gap-3 rounded-card border border-info-line bg-primary-subtle px-3 py-2">
                    <div className="flex items-center gap-1.5 text-control text-primary">
                      <Ship size={14} aria-hidden="true" className="shrink-0" />
                      <span>
                        <strong>Linked to Schedule:</strong>{' '}
                        {linkedSchedule.linerName || '-'} / {linkedSchedule.vesselName || '-'}
                        {linkedSchedule.voyageNumber ? ` V.${linkedSchedule.voyageNumber}` : ''}
                        {' · '}ETD: {linkedSchedule.etd ? new Date(linkedSchedule.etd).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '-'}
                        {' · '}ETA: {linkedSchedule.eta ? new Date(linkedSchedule.eta).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '-'}
                      </span>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setLinkedSchedule(null)}>Unlink</Button>
                  </div>
                )}

                {/* Rate type tabs */}
                <div role="group" aria-label="Rate type" className="flex flex-wrap gap-2">
                  {(['vessel-spot', 'fak', 'special'] as ManualRateTab[]).map(tab => (
                    <Button
                      key={tab}
                      size="sm"
                      aria-pressed={mrTab === tab}
                      className={cn(mrTab === tab && SELECTED_TOGGLE)}
                      onClick={() => setMrTab(tab)}
                    >
                      {MR_TAB_LABELS[tab]}
                    </Button>
                  ))}
                </div>

                {/* Form card */}
                <div className="flex flex-col gap-5 rounded-card border border-line-soft bg-surface p-5">

                  {/* ── Carrier & service ── */}
                  <section className="flex flex-col gap-3">
                    <SectionTitle>Carrier &amp; service</SectionTitle>
                    {(inquiry.preferred_liners?.length ?? 0) > 0 && !mrLinerOther && (
                      <div role="group" aria-label="Preferred liners" className="flex flex-wrap gap-2">
                        {(inquiry.preferred_liners || []).map(l => (
                          <Button key={l} size="sm" aria-pressed={mrLiner === l} className={cn(mrLiner === l && SELECTED_TOGGLE)} onClick={() => setMrLiner(l)}>
                            {l}
                          </Button>
                        ))}
                        <Button size="sm" variant="ghost" onClick={() => { setMrLinerOther(true); setMrLiner('') }}>
                          Other
                        </Button>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                      <Field label="Liner" required>
                        {ids => linkedSchedule ? (
                          <Input {...ids} className={READ_ONLY} value={mrLiner} readOnly />
                        ) : !mrLinerOther ? (
                          <Select
                            {...ids}
                            value={mrLiner}
                            onChange={v => {
                              if (v === '__other__') {
                                setMrLinerOther(true)
                                setMrLiner('')
                              } else {
                                setMrLiner(v)
                              }
                            }}
                            options={preferredLinerOptions}
                          />
                        ) : (
                          <>
                            <ComboBox {...ids} value={mrLiner} onChange={setMrLiner} items={linerItems} placeholder="Type to search liners..." />
                            {inquiry.preferred_liners?.length ? (
                              <button
                                type="button"
                                className="self-start border-none bg-transparent p-0 text-label text-primary underline"
                                onClick={() => { setMrLinerOther(false); setMrLiner('') }}
                              >
                                Back to preferred liners
                              </button>
                            ) : null}
                          </>
                        )}
                      </Field>
                      <Field label="Trade Lane" required>
                        {ids => <Select {...ids} value={mrTradeLaneId} onChange={setMrTradeLaneId} placeholder={tradeLanePlaceholder} options={tradeLaneOptions} />}
                      </Field>
                      <Field label="Service Lane">
                        {ids => <ComboBox {...ids} value={mrServiceLane} onChange={setMrServiceLane} items={serviceLaneItems} placeholder="Type to search..." />}
                      </Field>
                      <Field label="Sales Contact">
                        {ids => <Select {...ids} value={mrSalesperson} onChange={setMrSalesperson} options={salesContactOptions} />}
                      </Field>
                    </div>
                  </section>

                  {/* ── Route & free time ── */}
                  <section className="flex flex-col gap-3">
                    <SectionTitle>Route &amp; free time</SectionTitle>
                    <div className="grid grid-cols-[1fr_1fr_0.7fr] gap-x-4 gap-y-3">
                      <Field label="Origin" required>
                        {ids => linkedSchedule
                          ? <Input {...ids} className={READ_ONLY} value={mrOrigin} readOnly />
                          : <PortCombobox {...ids} value={mrOrigin} onChange={setMrOrigin} placeholder="Origin port" />}
                      </Field>
                      <Field label="Destination" required>
                        {ids => linkedSchedule
                          ? <Input {...ids} className={READ_ONLY} value={mrDestination} readOnly />
                          : <PortCombobox {...ids} value={mrDestination} onChange={setMrDestination} placeholder="Destination port" />}
                      </Field>
                      <Field label="Free Days">
                        {ids => <Input {...ids} value={mrFreeTime} onChange={e => setMrFreeTime(e.target.value)} placeholder="e.g. 14" />}
                      </Field>
                    </div>
                  </section>

                  {/* ── Vessel (spot rate only) ── */}
                  {mrTab === 'vessel-spot' && (
                    <section className="flex flex-col gap-3">
                      <SectionTitle>Vessel</SectionTitle>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                        <Field label="Vessel Name" required>
                          {ids => <Input {...ids} value={mrVesselName} onChange={e => setMrVesselName(e.target.value)} placeholder="e.g. Maersk Sealand" />}
                        </Field>
                        <Field label="Voyage" required>
                          {ids => <Input {...ids} value={mrVoyage} onChange={e => setMrVoyage(e.target.value)} placeholder="e.g. 2607E" />}
                        </Field>
                        <Field label="Vessel ETD" required>
                          {ids => <DatePicker {...ids} value={mrVesselEtd} onChange={setMrVesselEtd} />}
                        </Field>
                        <Field label="Vessel ETA" required>
                          {ids => <DatePicker {...ids} value={mrVesselEta} onChange={setMrVesselEta} />}
                        </Field>
                        <Field label="FCL Opening" required className="col-span-full">
                          {ids => (
                            <div className="grid grid-cols-2 gap-x-4">
                              <DatePicker {...ids} value={mrFclOpenDate} onChange={setMrFclOpenDate} />
                              <TimeField aria-label="FCL opening time" value={mrFclOpenTime} onChange={setMrFclOpenTime} />
                            </div>
                          )}
                        </Field>
                        <Field label="FCL Cutoff" required className="col-span-full">
                          {ids => (
                            <div className="grid grid-cols-2 gap-x-4">
                              <DatePicker {...ids} value={mrFclCutDate} onChange={setMrFclCutDate} />
                              <TimeField aria-label="FCL cutoff time" value={mrFclCutTime} onChange={setMrFclCutTime} />
                            </div>
                          )}
                        </Field>
                      </div>
                    </section>
                  )}

                  {/* ── Commodity (special only) ── */}
                  {mrTab === 'special' && (
                    <section className="flex flex-col gap-3">
                      <SectionTitle>Commodity</SectionTitle>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                        <Field label="Commodity Type">
                          {ids => <ComboBox {...ids} value={mrCommodityType} onChange={setMrCommodityType} items={COMMODITY_ITEMS} placeholder="Select or type..." />}
                        </Field>
                        <Field label="Commodity Name">
                          {ids => <Input {...ids} value={mrCommodityName} onChange={e => setMrCommodityName(e.target.value)} placeholder="e.g. Cotton T-shirts" />}
                        </Field>
                      </div>
                    </section>
                  )}

                  {/* ── Container rates ── */}
                  <section className="flex flex-col gap-3">
                    <SectionTitle action={<Button size="sm" icon={<Plus size={14} aria-hidden="true" />} onClick={addMrContainer}>Add container</Button>}>
                      Container rates
                    </SectionTitle>
                    <div className="@container flex flex-col gap-2">
                      <div className={cn(CONTAINER_GRID, 'items-end')}>
                        <ColumnLabel>Type</ColumnLabel>
                        <ColumnLabel>TUs</ColumnLabel>
                        <ColumnLabel>Max weight</ColumnLabel>
                        <ColumnLabel required>Rate</ColumnLabel>
                        <ColumnLabel>Currency</ColumnLabel>
                        <div />
                      </div>
                      {mrContainers.map((ct, idx) => (
                        <div key={idx} className={cn(CONTAINER_GRID, 'items-center')}>
                          <Select aria-label={`Container type, row ${idx + 1}`} value={ct.containerType} onChange={v => updateMrContainer(idx, { containerType: v })} options={CONTAINER_TYPE_OPTIONS} />
                          <Input aria-label={`TUs, row ${idx + 1}`} className="@max-[446px]:px-1" value={ct.tus} onChange={e => updateMrContainer(idx, { tus: e.target.value })} placeholder="10" />
                          <Input aria-label={`Max weight, row ${idx + 1}`} className="@max-[446px]:px-1" value={ct.maxWeight} onChange={e => updateMrContainer(idx, { maxWeight: e.target.value })} placeholder="28000 kg" />
                          <NumberInput aria-label={`Rate, row ${idx + 1}`} aria-required className="@max-[446px]:px-1" value={ct.rate} onChange={e => updateMrContainer(idx, { rate: e.target.value })} placeholder="1650" min={0} />
                          <Select aria-label={`Currency, row ${idx + 1}`} value={ct.currency} onChange={v => updateMrContainer(idx, { currency: v })} options={RATE_CURRENCY_OPTIONS} />
                          <RemoveButton label={`Remove container row ${idx + 1}`} disabled={mrContainers.length === 1} onClick={() => removeMrContainer(idx)} />
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* ── Validity ── */}
                  <section className="flex flex-col gap-3">
                    <SectionTitle>Validity</SectionTitle>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                      <Field label="Valid From" required={mrTab !== 'vessel-spot'}>
                        {ids => <DatePicker {...ids} value={mrValidFrom} onChange={setMrValidFrom} />}
                      </Field>
                      <Field label="Valid To" required={mrTab !== 'vessel-spot'}>
                        {ids => <DatePicker {...ids} value={mrValidTo} onChange={setMrValidTo} />}
                      </Field>
                    </div>
                  </section>

                  {/* ── Flags ── */}
                  <div className="flex flex-wrap items-center gap-5">
                    <Checkbox checked={mrIsSold} onChange={setMrIsSold}>
                      <span className={cn(mrIsSold && 'font-semibold text-success')}>Mark as sold</span>
                    </Checkbox>
                    <Checkbox checked={mrIsCancelled} onChange={setMrIsCancelled}>
                      <span className={cn(mrIsCancelled && 'font-semibold text-danger')}>Mark as cancelled</span>
                    </Checkbox>
                  </div>

                  {/* ── Cancellation details ── */}
                  {mrIsCancelled && (
                    <div className="flex flex-col gap-3">
                      <Field label="Cancellation Reason">
                        {ids => <Input {...ids} value={mrCancelReason} onChange={e => setMrCancelReason(e.target.value)} placeholder="Reason for cancellation..." />}
                      </Field>
                      <div className="grid grid-cols-[1fr_0.45fr] gap-x-4">
                        <Field label="Cancellation Charge">
                          {ids => <NumberInput {...ids} min={0} value={mrCancelCharge} onChange={e => setMrCancelCharge(e.target.value)} placeholder="e.g. 200" />}
                        </Field>
                        <Field label="Currency">
                          {ids => <Select {...ids} value={mrCancelChargeCurrency} onChange={setMrCancelChargeCurrency} options={CURRENCY_OPTIONS} />}
                        </Field>
                      </div>
                    </div>
                  )}

                  {/* ── Surcharges ── */}
                  <section className="flex flex-col gap-3">
                    <SectionTitle action={
                      <Button size="sm" icon={<Plus size={14} aria-hidden="true" />} onClick={() => setMrSurcharges(prev => [...prev, { type: '', amount: '', currency: 'USD' }])}>
                        Add
                      </Button>
                    }>
                      Surcharges
                    </SectionTitle>
                    {mrSurcharges.length === 0 && (
                      <div className="text-control text-fg-muted">No surcharges added.</div>
                    )}
                    {mrSurcharges.length > 0 && (
                      <div className="flex flex-col gap-2">
                        {mrSurcharges.map((sc, idx) => (
                          <div key={idx} className="grid grid-cols-[1.4fr_1fr_0.8fr_32px] items-center gap-2">
                            <ComboBox aria-label={`Surcharge type, row ${idx + 1}`} value={sc.type}
                              onChange={v => setMrSurcharges(prev => prev.map((s, i) => i === idx ? { ...s, type: v } : s))}
                              items={SURCHARGE_ITEMS} placeholder="e.g. BAF" />
                            <NumberInput aria-label={`Surcharge amount, row ${idx + 1}`} value={sc.amount}
                              onChange={e => { const v = e.target.value; setMrSurcharges(prev => prev.map((s, i) => i === idx ? { ...s, amount: v } : s)) }}
                              placeholder="Amount" min={0} />
                            <Select aria-label={`Surcharge currency, row ${idx + 1}`} value={sc.currency}
                              onChange={v => setMrSurcharges(prev => prev.map((s, i) => i === idx ? { ...s, currency: v } : s))}
                              options={CURRENCY_OPTIONS} />
                            <RemoveButton label={`Remove surcharge row ${idx + 1}`} onClick={() => setMrSurcharges(prev => prev.filter((_, i) => i !== idx))} />
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* ── Additional information ── */}
                  <section className="flex flex-col gap-3">
                    <SectionTitle>Additional information</SectionTitle>
                    <Field label="Note">
                      {ids => <Input {...ids} value={mrNote} onChange={e => setMrNote(e.target.value)} placeholder="Any notes..." />}
                    </Field>
                    <Field label="Analysis Note">
                      {ids => <Input {...ids} value={mrSpecialRemark} onChange={e => setMrSpecialRemark(e.target.value)} placeholder="Analysis notes..." />}
                    </Field>
                  </section>

                  {/* ── Add to Brief ── */}
                  <div className="flex justify-end">
                    <Button variant="primary" icon={<Plus size={14} aria-hidden="true" />} disabled={!canAddEntry} onClick={addEntryToBrief}>
                      Add to brief
                    </Button>
                  </div>
                </div>
              </div>
            </div>
  )
}
