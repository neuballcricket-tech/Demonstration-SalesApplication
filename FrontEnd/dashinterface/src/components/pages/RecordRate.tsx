import { useState, useEffect, type ReactNode } from 'react'
import { ArrowLeft, Check, DollarSign, FileText, FileSpreadsheet, Plus } from 'lucide-react'
import {
  RATE_SOURCE_COLORS, linerDisplay,
  type LinerRecord, type TradeLaneRecord, type EmployeeRecord, type ClientRecord,
  type RateSourceType,
} from '../../types'
import { apiGetTradeLanes, apiGetEmployeesDb, apiGetClientsDb, apiCreateTariffRate, apiCreateContractedRate, apiCreateNacRate, BACKEND_ACTOR_ID } from '../../api'
import TagInput from '../shared/TagInput'
import PortCombobox from '../shared/PortCombobox'
import { BulkTariffUpload } from './recordRate/BulkTariffUpload'
import { RemoveButton } from './recordRate/RemoveButton'
import { Button, ComboBox, DatePicker, Field, Input, NumberInput, Select, Tooltip, uniqueItems, type Option } from '../ui'
import { labelClass } from '../ui/controlStyles'
import { cn } from '../../lib/cn'

const TARIFF_CONTAINER_OPTIONS: Option[] = ['20GP', '40GP', '40HC', '20 Reefer', '40 Reefer', '20 Flat Rack', '40 Flat Rack', '20 Open Tops', '40 Open Tops'].map(v => ({ value: v, label: v }))
const CONTRACTED_CONTAINER_OPTIONS: Option[] = ['20GP', '40GP', '40HC'].map(v => ({ value: v, label: v }))
const CURRENCY_OPTIONS: Option[] = ['USD', 'EUR', 'LKR', 'GBP', 'SGD'].map(v => ({ value: v, label: v }))
/** Section heading with a dot in the rate type's colour. */
function SectionHead({ color, className, action, children }: { color: string; className?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className={cn('col-span-full mt-2 flex items-center gap-2 border-b border-line-soft pb-2 text-label font-bold tracking-label text-fg-muted uppercase', className)}>
      <span className="size-1.5 shrink-0 rounded-full" style={{ background: color }} />
      {children}
      {action && <span className="ml-auto">{action}</span>}
    </div>
  )
}

/** Column heading above the container-rate rows. */
function ColumnLabel({ required, children }: { required?: boolean; children: ReactNode }) {
  return (
    <span className={labelClass}>
      {children}
      {required && <span aria-hidden="true" className="ml-0.5 text-danger">*</span>}
    </span>
  )
}

interface TariffContainerRate {
  containerType: string
  weight: string
  rate: number | ''
  currency: string
}
const emptyTariffContainer = (): TariffContainerRate => ({ containerType: '', weight: '', rate: '', currency: 'USD' })

interface ContractedContainerRate {
  containerType: string
  contractedVolume: string
  weight: string
  rate: number | ''
  currency: string
}
const emptyContractedContainer = (): ContractedContainerRate => ({ containerType: '', contractedVolume: '', weight: '', rate: '', currency: 'USD' })

interface RecordRateProps {
  onFlash: (msg: string, action?: { label: string; onClick: () => void }) => void
  onGoBack: () => void
  linerList: LinerRecord[]
  /** A carrier upload to open straight away (a link from the chat): AI Upload opens on its review. */
  openUploadId?: number
  /** May record NAC rates (rate.nac E): the NAC rate type is left out otherwise */
  canRecordNac: boolean
}

export default function RecordRate({ onFlash, onGoBack, linerList, openUploadId, canRecordNac }: RecordRateProps) {
  // Mode: edit form or review summary
  const [mode, setMode] = useState<'edit' | 'review'>('edit')
  // Rate type
  const [rrType, setRrType] = useState<RateSourceType>('Tariff Rate')
  // FK-backed fields
  const [rrLinerId, setRrLinerId] = useState<number | ''>('')
  const [rrTradeLaneId, setRrTradeLaneId] = useState<number | ''>('')
  // Common fields
  const [, setRrContainerType] = useState('')
  const [, setRrRate] = useState<number | ''>('')
  const [, setRrCurrency] = useState('USD')
  const [rrValidFrom, setRrValidFrom] = useState('')
  const [rrValidTo, setRrValidTo] = useState('')
  // Contracted extras
  const [rrContractId, setRrContractId] = useState('')
  const [rrSalesPersonId, setRrSalesPersonId] = useState<number | ''>('')
  const [rrServiceLane, setRrServiceLane] = useState('')
  const [rrOrigin, setRrOrigin] = useState('')
  const [rrDestination, setRrDestination] = useState('')
  const [rrFreeTime, setRrFreeTime] = useState('')
  const [, setRrContainerWeight] = useState('')
  const [, setRrContractedVolume] = useState('')
  const [rrNote, setRrNote] = useState('')
  const [rrSpecialRemark, setRrSpecialRemark] = useState('')
  // Tariff - per-container rates
  const [rrTariffContainers, setRrTariffContainers] = useState<TariffContainerRate[]>([emptyTariffContainer()])
  // Contracted - per-container rates
  const [rrContractedContainers, setRrContractedContainers] = useState<ContractedContainerRate[]>([emptyContractedContainer()])
  // NAC - per-container rates (same shape as Contracted)
  const [rrNacContainers, setRrNacContainers] = useState<ContractedContainerRate[]>([emptyContractedContainer()])
  // NAC extras
  const [rrNacRefNo, setRrNacRefNo] = useState('')
  const [rrNacCustomerName, setRrNacCustomerName] = useState('')
  // Contracted - applicable customers
  const [rrApplicableCustomers, setRrApplicableCustomers] = useState<string[]>([])

  // Bulk upload state
  const [entryMode, setEntryMode] = useState<'manual' | 'bulk'>(openUploadId ? 'bulk' : 'manual')
  // An Excel upload or save is running: switching rate type or entry mode would drop its result
  const [bulkBusy, setBulkBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  // Reference data
  const [tradeLaneList, setTradeLaneList] = useState<TradeLaneRecord[]>([])
  const [tradeLaneStatus, setTradeLaneStatus] = useState<'loading' | 'loaded' | 'error'>('loading')
  const [dbEmployeeList, setDbEmployeeList] = useState<EmployeeRecord[]>([])
  const [dbClientList, setDbClientList] = useState<ClientRecord[]>([])

  useEffect(() => {
    apiGetTradeLanes()
      .then(lanes => {
        setTradeLaneList(lanes)
        setTradeLaneStatus('loaded')
      })
      .catch(() => setTradeLaneStatus('error'))
    apiGetEmployeesDb().then(setDbEmployeeList).catch(() => {})
    apiGetClientsDb().then(setDbClientList).catch(() => {})
  }, [])

  const resetForm = () => {
    setMode('edit')
    setRrType('Tariff Rate'); setRrLinerId(''); setRrTradeLaneId('')
    setRrContainerType(''); setRrRate(''); setRrCurrency('USD')
    setRrValidFrom(''); setRrValidTo('')
    setRrContractId(''); setRrSalesPersonId(''); setRrServiceLane('')
    setRrOrigin(''); setRrDestination(''); setRrFreeTime('')
    setRrContainerWeight(''); setRrContractedVolume('')
    setRrNote(''); setRrSpecialRemark('')
    setRrNacRefNo(''); setRrNacCustomerName('')
    setRrApplicableCustomers([])
    setRrTariffContainers([emptyTariffContainer()])
    setRrContractedContainers([emptyContractedContainer()])
    setRrNacContainers([emptyContractedContainer()])
    setEntryMode('manual')
  }

  // Name resolution helpers for review
  const linerName = linerList.find(l => l.lin_id === rrLinerId)?.name ?? '-'
  const selectedTradeLane = tradeLaneList.find(t => t.trln_id === rrTradeLaneId)
  const laneName = selectedTradeLane?.trln_name ?? '-'
  const salesName = dbEmployeeList.find(e => e.emp_id === rrSalesPersonId)?.name ?? '-'

  // Tariff container helpers
  const updateTariffContainer = (idx: number, patch: Partial<TariffContainerRate>) =>
    setRrTariffContainers(prev => prev.map((c, i) => i === idx ? { ...c, ...patch } : c))
  const addTariffContainer = () => setRrTariffContainers(prev => [...prev, emptyTariffContainer()])
  const removeTariffContainer = (idx: number) => setRrTariffContainers(prev => prev.filter((_, i) => i !== idx))

  // Contracted container helpers
  const updateContractedContainer = (idx: number, patch: Partial<ContractedContainerRate>) =>
    setRrContractedContainers(prev => prev.map((c, i) => i === idx ? { ...c, ...patch } : c))
  const addContractedContainer = () => setRrContractedContainers(prev => [...prev, emptyContractedContainer()])
  const removeContractedContainer = (idx: number) => setRrContractedContainers(prev => prev.filter((_, i) => i !== idx))

  // NAC container helpers
  const updateNacContainer = (idx: number, patch: Partial<ContractedContainerRate>) =>
    setRrNacContainers(prev => prev.map((c, i) => i === idx ? { ...c, ...patch } : c))
  const addNacContainer = () => setRrNacContainers(prev => [...prev, emptyContractedContainer()])
  const removeNacContainer = (idx: number) => setRrNacContainers(prev => prev.filter((_, i) => i !== idx))

  const handleSave = async () => {
    // The backend requires a valid trade lane on every rate (Review & Save stays disabled without one)
    if (saving || !canSave || !selectedTradeLane) return
    const trLnId = selectedTradeLane.trln_id
    const salespersonId = rrSalesPersonId !== '' ? rrSalesPersonId : BACKEND_ACTOR_ID
    const summarise = (arr: (TariffContainerRate | ContractedContainerRate)[]) =>
      arr.filter(c => c.rate !== '').map(c => `${c.containerType || '?'}: ${c.rate} ${c.currency}`).join(', ')
    const containers = rrType === 'Tariff Rate' ? rrTariffContainers : rrType === 'Contracted' ? rrContractedContainers : rrNacContainers

    // One POST per container row that has a rate
    type SaveJob = { row: TariffContainerRate | ContractedContainerRate; request: () => Promise<unknown> }
    let jobs: SaveJob[]
    if (rrType === 'Tariff Rate') {
      jobs = rrTariffContainers.filter(c => c.rate !== '').map(ct => ({
        row: ct,
        request: () => apiCreateTariffRate({
          lin_id: rrLinerId !== '' ? rrLinerId : undefined,
          tr_ln_id: trLnId,
          updated_by: BACKEND_ACTOR_ID,
          emp_id_sales: salespersonId,
          origin: rrOrigin,
          destination: rrDestination,
          valid_from: rrValidFrom || undefined,
          valid_to: rrValidTo || undefined,
          max_weight: ct.weight.trim() ? (parseInt(ct.weight) || 0) : 0,
          container_type: ct.containerType || undefined,
          rate: ct.rate,
          currency: ct.currency,
          free_time: rrFreeTime.trim() || undefined,
          note: rrNote || undefined,
          special_remark: rrSpecialRemark || undefined,
        }),
      }))
    } else if (rrType === 'Contracted') {
      jobs = rrContractedContainers.filter(c => c.rate !== '').map(cc => ({
        row: cc,
        request: () => apiCreateContractedRate({
          lin_id: rrLinerId !== '' ? rrLinerId : undefined,
          tr_ln_id: trLnId,
          contract_ref_id: rrContractId || undefined,
          valid_from: rrValidFrom || undefined,
          valid_to: rrValidTo || undefined,
          contracted_volume: cc.contractedVolume.trim() ? (parseInt(cc.contractedVolume) || 0) : 0,
          container_type: cc.containerType || undefined,
          updated_by: BACKEND_ACTOR_ID,
          origin: rrOrigin,
          destination: rrDestination,
          rate: cc.rate,
          currency: cc.currency,
          emp_id_sales: salespersonId,
          emp_id_cs: BACKEND_ACTOR_ID,
          free_time: rrFreeTime.trim() || undefined,
          max_weight: cc.weight.trim() ? parseInt(cc.weight) : undefined,
          note: rrNote || undefined,
          special_remark: rrSpecialRemark || undefined,
          client_ids: rrApplicableCustomers.length > 0
            ? rrApplicableCustomers
                .map(name => dbClientList.find(c => c.name === name)?.cli_id)
                .filter((id): id is number => id !== undefined)
            : undefined,
        }),
      }))
    } else {
      // NAC
      const cliId = dbClientList.find(c => c.name === rrNacCustomerName)?.cli_id
      jobs = rrNacContainers.filter(c => c.rate !== '').map(nc => ({
        row: nc,
        request: () => apiCreateNacRate({
          cli_id: cliId,
          lin_id: rrLinerId !== '' ? rrLinerId : undefined,
          tr_ln_id: trLnId,
          nac_ref_id: rrNacRefNo || undefined,
          origin: rrOrigin,
          destination: rrDestination,
          valid_from: rrValidFrom || undefined,
          valid_to: rrValidTo || undefined,
          container_type: nc.containerType || undefined,
          rate: nc.rate,
          currency: nc.currency,
          contracted_volume: nc.contractedVolume.trim() ? (parseInt(nc.contractedVolume) || 0) : 0,
          emp_id_sales: salespersonId,
          emp_id_cs: BACKEND_ACTOR_ID,
          free_time: rrFreeTime.trim() || undefined,
          max_weight: nc.weight.trim() ? parseInt(nc.weight) : undefined,
          note: rrNote || undefined,
          special_remark: rrSpecialRemark || undefined,
        }),
      }))
    }

    setSaving(true)
    try {
      const results = await Promise.allSettled(jobs.map(j => j.request()))
      const failed = jobs.filter((_, i) => results[i].status === 'rejected')
      if (failed.length === 0) {
        onFlash(`Rate recorded: ${rrType} · ${linerName} · ${laneName} · ${summarise(containers)}`)
        resetForm()
        return
      }
      // Keep only the rows that did not save, so pressing Save again cannot create duplicates
      const failedRows = new Set<object>(failed.map(j => j.row))
      const keepUnsaved = <T extends { rate: number | '' }>(rows: T[]) => rows.filter(r => r.rate === '' || failedRows.has(r))
      if (rrType === 'Tariff Rate') setRrTariffContainers(rows => keepUnsaved(rows))
      else if (rrType === 'Contracted') setRrContractedContainers(rows => keepUnsaved(rows))
      else setRrNacContainers(rows => keepUnsaved(rows))
      const reasons = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected').map(r => r.reason)
      console.error('[RecordRate] rate save failed:', reasons)
      const firstReason = reasons[0] instanceof Error ? reasons[0].message : String(reasons[0])
      const saved = jobs.length - failed.length
      onFlash(`${saved} of ${jobs.length} rate row(s) saved, ${failed.length} failed. Fix and press Confirm & Save again. (${firstReason.slice(0, 140)})`)
    } finally {
      setSaving(false)
    }
  }

  const hasRate = rrType === 'Tariff Rate'
    ? rrTariffContainers.some(c => c.rate !== '')
    : rrType === 'Contracted'
      ? rrContractedContainers.some(c => c.rate !== '')
      : rrNacContainers.some(c => c.rate !== '')
  // The backend requires contract_ref_id on a Contracted rate
  const hasContractRef = rrType !== 'Contracted' || rrContractId.trim() !== ''
  const canSave = Boolean(selectedTradeLane && rrOrigin && rrDestination && hasRate && hasContractRef)

  // Options for the shared controls
  const linerOptions: Option[] = linerList.map(l => ({ value: String(l.lin_id), label: `${linerDisplay(l)}${l.is_on_intra ? ' (INTTRA)' : ''}${l.has_portal ? ' (Portal)' : ''}` }))
  // A lane without an id cannot be saved, so it is not offered
  const tradeLaneOptions: Option[] = tradeLaneList.filter(t => t.trln_id != null).map(t => ({ value: String(t.trln_id), label: t.trln_name }))
  const salesOptions: Option[] = dbEmployeeList.map(e => ({ value: String(e.emp_id), label: `${e.name}${e.desig ? ` (${e.desig})` : ''}` }))
  // Optional salesperson: the empty choice stays selectable
  const optionalSalesOptions: Option[] = [{ value: '', label: '- Select salesperson -' }, ...salesOptions]
  const serviceLaneItems = uniqueItems(tradeLaneList.map(t => ({ value: t.trln_name })))
  const clientItems = uniqueItems(dbClientList.map(c => ({ value: c.name })))
  const toId = (v: string): number | '' => v === '' ? '' : Number(v)
  const tradeLanePlaceholder = tradeLaneStatus === 'loading' ? 'Loading trade lanes…'
    : tradeLaneStatus === 'error' ? 'Could not load trade lanes'
      : tradeLaneOptions.length ? '- Select trade lane -' : 'No trade lanes available'
  // Shown in the Route section of every rate type
  const tradeLaneField = (
    <Field label="Trade Lane" required>
      {ids => <Select {...ids} value={String(rrTradeLaneId)} onChange={v => setRrTradeLaneId(toId(v))} placeholder={tradeLanePlaceholder} options={tradeLaneOptions} />}
    </Field>
  )

  return (
    <div className="mx-auto max-w-[1200px] p-6">
      {/* Header */}
      <div className="mb-5 flex items-center gap-3">
        <Tooltip content={mode === 'review' ? 'Back to Edit' : 'Back to Workspace'}>
          <Button
            size="sm"
            className="w-7 px-0"
            icon={<ArrowLeft size={16} aria-hidden="true" />}
            aria-label={mode === 'review' ? 'Back to Edit' : 'Back to Workspace'}
            onClick={mode === 'review' ? () => setMode('edit') : onGoBack}
          />
        </Tooltip>
        <div>
          <div className="flex items-center gap-2 text-title font-bold text-fg">
            {mode === 'review' ? <><FileText size={18} className="text-primary" aria-hidden="true" /> Review Rate</> : <><DollarSign size={18} className="text-primary" aria-hidden="true" /> Record Rate</>}
          </div>
          <div className="mt-0.5 text-control text-fg-muted">
            {mode === 'review'
              ? 'Verify the details below. Click Back to make changes, or Confirm to save.'
              : 'Add a new rate to the database - select rate type and fill in the details.'}
          </div>
        </div>
      </div>

      {/* Form / Review */}
      <div className="rounded-card border border-line-soft bg-surface p-4">

        {mode === 'edit' && <>
        {/* Rate Type Selector */}
        <div className="mb-4 flex flex-col gap-1">
          <span id="rr-rate-type-label" className={labelClass}>Rate Type<span aria-hidden="true" className="ml-0.5 text-danger">*</span></span>
          <div role="group" aria-labelledby="rr-rate-type-label" aria-description="Required" className="flex flex-wrap gap-2">
            {(['Tariff Rate', 'Contracted', ...(canRecordNac ? ['NAC'] : [])] as RateSourceType[]).map(t => (
              <Button
                key={t}
                size="sm"
                aria-pressed={rrType === t}
                className={cn(rrType === t && 'text-white')}
                style={rrType === t ? { background: RATE_SOURCE_COLORS[t], borderColor: RATE_SOURCE_COLORS[t] } : undefined}
                disabled={bulkBusy}
                onClick={() => setRrType(t)}
              >
                {t}
              </Button>
            ))}
          </div>
        </div>

        {/* Entry mode toggle - only for Tariff Rate */}
        {rrType === 'Tariff Rate' && (
          <div className="mb-4 flex flex-col gap-1">
            <span id="rr-entry-mode-label" className={labelClass}>Entry Mode</span>
            <div role="group" aria-labelledby="rr-entry-mode-label" className="flex gap-2">
              {([['manual', 'Manual Entry'], ['bulk', 'AI Upload']] as const).map(([key, label]) => (
                <Button
                  key={key}
                  size="sm"
                  aria-pressed={entryMode === key}
                  className={cn(entryMode === key && 'border-primary bg-primary text-white hover:bg-primary-hover')}
                  icon={key === 'bulk' ? <FileSpreadsheet size={14} aria-hidden="true" /> : undefined}
                  disabled={bulkBusy}
                  onClick={() => setEntryMode(key)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
        )}

        {/* ---- Bulk Upload UI ---- */}
        {rrType === 'Tariff Rate' && entryMode === 'bulk' && <BulkTariffUpload onFlash={onFlash} onBusyChange={setBulkBusy} linerList={linerList} tradeLanes={tradeLaneList} openUploadId={openUploadId} />}

        {/* ---- Tariff Rate fields (manual) ---- */}
        {rrType === 'Tariff Rate' && entryMode === 'manual' && (
          <div className="mb-3 grid grid-cols-2 gap-x-4 gap-y-3">
            {/* - Carrier & Service - */}
            <SectionHead color={RATE_SOURCE_COLORS['Tariff Rate']}>Carrier & Service</SectionHead>
            <Field label="Liner" required>
              {ids => <Select {...ids} value={String(rrLinerId)} onChange={v => setRrLinerId(toId(v))} placeholder="- Select liner -" options={linerOptions} />}
            </Field>
            <Field label="Salesperson">
              {ids => <Select {...ids} value={String(rrSalesPersonId)} onChange={v => setRrSalesPersonId(toId(v))} options={optionalSalesOptions} />}
            </Field>

            {/* - Route - */}
            <SectionHead color={RATE_SOURCE_COLORS['Tariff Rate']}>Route</SectionHead>
            <Field label="Origin" required>
              {ids => <PortCombobox {...ids} value={rrOrigin} onChange={setRrOrigin} placeholder="Origin port" />}
            </Field>
            <Field label="Destination" required>
              {ids => <PortCombobox {...ids} value={rrDestination} onChange={setRrDestination} placeholder="Destination port" />}
            </Field>
            {tradeLaneField}
            <Field label="Free Time (days)">
              {ids => <NumberInput {...ids} value={rrFreeTime} onChange={e => setRrFreeTime(e.target.value)} min={0} placeholder="e.g. 14" />}
            </Field>
            <Field label="Service Lane">
              {ids => <ComboBox {...ids} value={rrServiceLane} onChange={setRrServiceLane} items={serviceLaneItems} placeholder="Type to filter..." />}
            </Field>
            {/* - Validity - */}
            <SectionHead color={RATE_SOURCE_COLORS['Tariff Rate']}>Validity</SectionHead>
            <Field label="Valid From" required>
              {ids => <DatePicker {...ids} value={rrValidFrom} onChange={setRrValidFrom} />}
            </Field>
            <Field label="Valid To" required>
              {ids => <DatePicker {...ids} value={rrValidTo} onChange={setRrValidTo} />}
            </Field>

            {/* - Container Rates - */}
            <SectionHead color={RATE_SOURCE_COLORS['Tariff Rate']} action={<Button size="sm" icon={<Plus size={14} aria-hidden="true" />} onClick={addTariffContainer}>Add</Button>}>Container Rates</SectionHead>
            <div className="col-span-full flex flex-col gap-2">
              <div className="grid grid-cols-[1.2fr_0.8fr_1fr_0.65fr_32px] gap-2">
                <ColumnLabel required>Container Type</ColumnLabel>
                <ColumnLabel>Max Weight</ColumnLabel>
                <ColumnLabel required>Rate</ColumnLabel>
                <ColumnLabel>Currency</ColumnLabel>
                <div />
              </div>
              {rrTariffContainers.map((ct, idx) => (
                <div key={idx} className="grid grid-cols-[1.2fr_0.8fr_1fr_0.65fr_32px] items-center gap-2">
                  <Select aria-label={`Container type, row ${idx + 1}`} aria-required value={ct.containerType} onChange={v => updateTariffContainer(idx, { containerType: v })} placeholder="- Select -" options={TARIFF_CONTAINER_OPTIONS} />
                  <Input aria-label={`Max weight, row ${idx + 1}`} value={ct.weight} onChange={e => updateTariffContainer(idx, { weight: e.target.value })} placeholder="e.g. 28000 kg" />
                  <NumberInput aria-label={`Rate, row ${idx + 1}`} aria-required value={ct.rate} onChange={e => updateTariffContainer(idx, { rate: e.target.value === '' ? '' : Number(e.target.value) })} min={0} placeholder="e.g. 2100.00" />
                  <Select aria-label={`Currency, row ${idx + 1}`} value={ct.currency} onChange={v => updateTariffContainer(idx, { currency: v })} placeholder="- Select -" options={CURRENCY_OPTIONS} />
                  <RemoveButton label={`Remove row ${idx + 1}`} disabled={rrTariffContainers.length === 1} onClick={() => removeTariffContainer(idx)} />
                </div>
              ))}
            </div>

            {/* - Additional Information - */}
            <SectionHead color={RATE_SOURCE_COLORS['Tariff Rate']}>Additional Information</SectionHead>
            <Field label="Note" className="col-span-full">
              {ids => <Input {...ids} value={rrNote} onChange={e => setRrNote(e.target.value)} placeholder="Any notes..." />}
            </Field>
            <Field label="Analysis Note" className="col-span-full">
              {ids => <Input {...ids} value={rrSpecialRemark} onChange={e => setRrSpecialRemark(e.target.value)} placeholder="Special remarks..." />}
            </Field>
          </div>
        )}

        {/* ---- Contracted fields ---- */}
        {rrType === 'Contracted' && (
          <div className="mb-3 grid grid-cols-2 gap-x-4 gap-y-3">
            {/* - Contract & Assignment - */}
            <SectionHead color={RATE_SOURCE_COLORS['Contracted']}>Contract & Assignment</SectionHead>
            <Field label="Contract Reference" required>
              {ids => <Input {...ids} value={rrContractId} onChange={e => setRrContractId(e.target.value)} placeholder="Sent by the liner" />}
            </Field>
            <Field label="Liner" required>
              {ids => <Select {...ids} value={String(rrLinerId)} onChange={v => setRrLinerId(toId(v))} placeholder="- Select liner -" options={linerOptions} />}
            </Field>
            <Field label="Sales Person">
              {ids => <Select {...ids} value={String(rrSalesPersonId)} onChange={v => setRrSalesPersonId(toId(v))} options={optionalSalesOptions} />}
            </Field>
            <Field label="Applicable Customers" className="col-span-full">
              {ids => (
                <TagInput
                  {...ids}
                  values={rrApplicableCustomers}
                  onChange={setRrApplicableCustomers}
                  suggestions={dbClientList.map(c => c.name)}
                  placeholder="Type to add customers..."
                />
              )}
            </Field>

            {/* - Route - */}
            <SectionHead color={RATE_SOURCE_COLORS['Contracted']}>Route</SectionHead>
            <Field label="Origin" required>
              {ids => <PortCombobox {...ids} value={rrOrigin} onChange={setRrOrigin} placeholder="Origin port" />}
            </Field>
            <Field label="Destination" required>
              {ids => <PortCombobox {...ids} value={rrDestination} onChange={setRrDestination} placeholder="Destination port" />}
            </Field>
            {tradeLaneField}
            <Field label="Free Time (days)">
              {ids => <NumberInput {...ids} value={rrFreeTime} onChange={e => setRrFreeTime(e.target.value)} min={0} placeholder="e.g. 14" />}
            </Field>
            <Field label="Service Lane">
              {ids => <ComboBox {...ids} value={rrServiceLane} onChange={setRrServiceLane} items={serviceLaneItems} placeholder="Type to filter..." />}
            </Field>
            {/* - Validity - */}
            <SectionHead color={RATE_SOURCE_COLORS['Contracted']}>Validity</SectionHead>
            <Field label="Valid From" required>
              {ids => <DatePicker {...ids} value={rrValidFrom} onChange={setRrValidFrom} />}
            </Field>
            <Field label="Valid To" required>
              {ids => <DatePicker {...ids} value={rrValidTo} onChange={setRrValidTo} />}
            </Field>

            {/* - Container Rates - */}
            <SectionHead color={RATE_SOURCE_COLORS['Contracted']} action={<Button size="sm" icon={<Plus size={14} aria-hidden="true" />} onClick={addContractedContainer}>Add</Button>}>Container Rates</SectionHead>
            <div className="col-span-full flex flex-col gap-2">
              <div className="grid grid-cols-[1.1fr_0.65fr_0.75fr_0.85fr_0.6fr_32px] gap-2">
                <ColumnLabel required>Container Type</ColumnLabel>
                <ColumnLabel>Contracted TUs</ColumnLabel>
                <ColumnLabel>Max Weight</ColumnLabel>
                <ColumnLabel required>Rate</ColumnLabel>
                <ColumnLabel>Currency</ColumnLabel>
                <div />
              </div>
              {rrContractedContainers.map((cc, idx) => (
                <div key={idx} className="grid grid-cols-[1.1fr_0.65fr_0.75fr_0.85fr_0.6fr_32px] items-center gap-2">
                  <Select aria-label={`Container type, row ${idx + 1}`} aria-required value={cc.containerType} onChange={v => updateContractedContainer(idx, { containerType: v })} placeholder="- Select -" options={CONTRACTED_CONTAINER_OPTIONS} />
                  <NumberInput aria-label={`Contracted TUs, row ${idx + 1}`} value={cc.contractedVolume} onChange={e => updateContractedContainer(idx, { contractedVolume: e.target.value })} min={0} placeholder="e.g. 500" />
                  <Input aria-label={`Max weight, row ${idx + 1}`} value={cc.weight} onChange={e => updateContractedContainer(idx, { weight: e.target.value })} placeholder="e.g. 28000 kg" />
                  <NumberInput aria-label={`Rate, row ${idx + 1}`} aria-required value={cc.rate} onChange={e => updateContractedContainer(idx, { rate: e.target.value === '' ? '' : Number(e.target.value) })} min={0} placeholder="e.g. 2450.00" />
                  <Select aria-label={`Currency, row ${idx + 1}`} value={cc.currency} onChange={v => updateContractedContainer(idx, { currency: v })} placeholder="- Select -" options={CURRENCY_OPTIONS} />
                  <RemoveButton label={`Remove row ${idx + 1}`} disabled={rrContractedContainers.length === 1} onClick={() => removeContractedContainer(idx)} />
                </div>
              ))}
            </div>

            {/* - Additional Information - */}
            <SectionHead color={RATE_SOURCE_COLORS['Contracted']}>Additional Information</SectionHead>
            <Field label="Note" className="col-span-full">
              {ids => <Input {...ids} value={rrNote} onChange={e => setRrNote(e.target.value)} placeholder="Any notes..." />}
            </Field>
            <Field label="Analysis Note" className="col-span-full">
              {ids => <Input {...ids} value={rrSpecialRemark} onChange={e => setRrSpecialRemark(e.target.value)} placeholder="Special remarks..." />}
            </Field>
          </div>
        )}

        {/* ---- NAC fields ---- */}
        {rrType === 'NAC' && (
          <div className="mb-3 grid grid-cols-2 gap-x-4 gap-y-3">
            {/* - Customer & Reference - */}
            <SectionHead color={RATE_SOURCE_COLORS['NAC']}>Customer & Reference</SectionHead>
            <Field label="NAC Reference No">
              {ids => <Input {...ids} value={rrNacRefNo} onChange={e => setRrNacRefNo(e.target.value)} placeholder="e.g. NAC-2026-001" />}
            </Field>
            <Field label="Customer Name" required>
              {ids => <ComboBox {...ids} value={rrNacCustomerName} onChange={setRrNacCustomerName} items={clientItems} placeholder="Type to filter..." />}
            </Field>
            <Field label="Sales Person" required>
              {ids => <Select {...ids} value={String(rrSalesPersonId)} onChange={v => setRrSalesPersonId(toId(v))} placeholder="- Select salesperson -" options={salesOptions} />}
            </Field>

            {/* - Carrier & Route - */}
            <SectionHead color={RATE_SOURCE_COLORS['NAC']}>Carrier & Route</SectionHead>
            <Field label="Liner" required>
              {ids => <Select {...ids} value={String(rrLinerId)} onChange={v => setRrLinerId(toId(v))} placeholder="- Select liner -" options={linerOptions} />}
            </Field>
            <Field label="Origin" required>
              {ids => <PortCombobox {...ids} value={rrOrigin} onChange={setRrOrigin} placeholder="Origin port" />}
            </Field>
            <Field label="Destination" required>
              {ids => <PortCombobox {...ids} value={rrDestination} onChange={setRrDestination} placeholder="Destination port" />}
            </Field>
            {tradeLaneField}
            <Field label="Free Time (days)">
              {ids => <NumberInput {...ids} value={rrFreeTime} onChange={e => setRrFreeTime(e.target.value)} min={0} placeholder="e.g. 14" />}
            </Field>

            {/* - Validity - */}
            <SectionHead color={RATE_SOURCE_COLORS['NAC']}>Validity</SectionHead>
            <Field label="Valid From" required>
              {ids => <DatePicker {...ids} value={rrValidFrom} onChange={setRrValidFrom} />}
            </Field>
            <Field label="Valid To" required>
              {ids => <DatePicker {...ids} value={rrValidTo} onChange={setRrValidTo} />}
            </Field>

            {/* - Container Rates - */}
            <SectionHead color={RATE_SOURCE_COLORS['NAC']} action={<Button size="sm" icon={<Plus size={14} aria-hidden="true" />} onClick={addNacContainer}>Add</Button>}>Container Rates</SectionHead>
            <div className="col-span-full flex flex-col gap-2">
              <div className="grid grid-cols-[1.1fr_0.65fr_0.75fr_0.85fr_0.6fr_32px] gap-2">
                <ColumnLabel required>Container Type</ColumnLabel>
                <ColumnLabel>Contracted TUs</ColumnLabel>
                <ColumnLabel>Max Weight</ColumnLabel>
                <ColumnLabel required>Rate</ColumnLabel>
                <ColumnLabel>Currency</ColumnLabel>
                <div />
              </div>
              {rrNacContainers.map((nc, idx) => (
                <div key={idx} className="grid grid-cols-[1.1fr_0.65fr_0.75fr_0.85fr_0.6fr_32px] items-center gap-2">
                  <Select aria-label={`Container type, row ${idx + 1}`} aria-required value={nc.containerType} onChange={v => updateNacContainer(idx, { containerType: v })} placeholder="- Select -" options={CONTRACTED_CONTAINER_OPTIONS} />
                  <NumberInput aria-label={`Contracted TUs, row ${idx + 1}`} value={nc.contractedVolume} onChange={e => updateNacContainer(idx, { contractedVolume: e.target.value })} min={0} placeholder="e.g. 500" />
                  <Input aria-label={`Max weight, row ${idx + 1}`} value={nc.weight} onChange={e => updateNacContainer(idx, { weight: e.target.value })} placeholder="e.g. 28000 kg" />
                  <NumberInput aria-label={`Rate, row ${idx + 1}`} aria-required value={nc.rate} onChange={e => updateNacContainer(idx, { rate: e.target.value === '' ? '' : Number(e.target.value) })} min={0} placeholder="e.g. 3200.00" />
                  <Select aria-label={`Currency, row ${idx + 1}`} value={nc.currency} onChange={v => updateNacContainer(idx, { currency: v })} placeholder="- Select -" options={CURRENCY_OPTIONS} />
                  <RemoveButton label={`Remove row ${idx + 1}`} disabled={rrNacContainers.length === 1} onClick={() => removeNacContainer(idx)} />
                </div>
              ))}
            </div>

            {/* - Additional Information - */}
            <SectionHead color={RATE_SOURCE_COLORS['NAC']}>Additional Information</SectionHead>
            <Field label="Note" className="col-span-full">
              {ids => <Input {...ids} value={rrNote} onChange={e => setRrNote(e.target.value)} placeholder="Any notes..." />}
            </Field>
            <Field label="Analysis Note" className="col-span-full">
              {ids => <Input {...ids} value={rrSpecialRemark} onChange={e => setRrSpecialRemark(e.target.value)} placeholder="Special remarks..." />}
            </Field>
          </div>
        )}


        {/* Edit Actions (manual mode only) */}
        {!(rrType === 'Tariff Rate' && entryMode === 'bulk') && (
        <div className="mt-4 flex justify-end gap-2 border-t border-line-soft pt-4">
          <Button onClick={onGoBack}>Back to Workspace</Button>
          <Button
            variant="primary"
            icon={<FileText size={14} aria-hidden="true" />}
            disabled={!canSave}
            onClick={() => setMode('review')}
          >
            Review & Save
          </Button>
        </div>
        )}
        </>}

        {/* ======== REVIEW MODE ======== */}
        {mode === 'review' && (() => {
          const accent = RATE_SOURCE_COLORS[rrType]
          const row = (label: string, value: string) => (
            <div className="flex justify-between border-b border-line-soft py-1 text-control">
              <span className="text-fg-muted">{label}</span>
              <strong className="font-bold text-fg">{value || '-'}</strong>
            </div>
          )
          const containerRows = (arr: (TariffContainerRate | ContractedContainerRate)[]) =>
            arr.filter(c => c.rate !== '').map((c, i) => (
              <div key={i} className={cn('rounded-card border border-line-soft bg-canvas p-3', i > 0 && 'mt-2')}>
                <div className="mb-1 text-label font-bold text-fg-muted uppercase">Container {i + 1}</div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-control text-fg">
                  <span className="text-fg-muted">Type</span><strong>{c.containerType || '-'}</strong>
                  {'contractedVolume' in c && c.contractedVolume && <><span className="text-fg-muted">Contracted TUs</span><strong>{c.contractedVolume}</strong></>}
                  {c.weight && <><span className="text-fg-muted">Max Weight</span><strong>{c.weight}</strong></>}
                  <span className="text-fg-muted">Rate</span><strong>{c.rate} {c.currency}</strong>
                </div>
              </div>
            ))

          return <>
            {/* Rate type badge */}
            <div className="mb-4">
              <span className="inline-block rounded-control px-3 py-1 text-label font-bold text-white" style={{ background: accent }}>{rrType}</span>
            </div>

            {/* Common fields */}
            <div className="mb-4">
              {rrType === 'Tariff Rate' && <>
                <SectionHead color={accent}>Carrier & Service</SectionHead>
                {row('Liner', linerName)}
                {row('Salesperson', salesName)}
                {row('Service Lane', rrServiceLane)}
              </>}

              {rrType === 'Contracted' && <>
                <SectionHead color={accent}>Contract & Assignment</SectionHead>
                {row('Contract Reference', rrContractId)}
                {row('Liner', linerName)}
                {row('Sales Person', salesName)}
                {row('Service Lane', rrServiceLane)}
                {rrApplicableCustomers.length > 0 && row('Applicable Customers', rrApplicableCustomers.join(', '))}
              </>}

              {rrType === 'NAC' && <>
                <SectionHead color={accent}>Customer & Reference</SectionHead>
                {row('NAC Reference No', rrNacRefNo)}
                {row('Customer Name', rrNacCustomerName)}
                {row('Sales Person', salesName)}
                <SectionHead color={accent} className="mt-4">Carrier</SectionHead>
                {row('Liner', linerName)}
              </>}
            </div>

            {/* Route */}
            <div className="mb-4">
              <SectionHead color={accent}>Route</SectionHead>
              {row('Trade Lane', laneName)}
              {row('Origin', rrOrigin)}
              {row('Destination', rrDestination)}
              {row('Free Time', rrFreeTime ? `${rrFreeTime} days` : '-')}
            </div>

            {/* Validity */}
            <div className="mb-4">
              <SectionHead color={accent}>Validity</SectionHead>
              {row('Valid From', rrValidFrom)}
              {row('Valid To', rrValidTo)}
            </div>

            {/* Container Rates */}
            <div className="mb-4">
              <SectionHead color={accent} className="mb-2">Container Rates</SectionHead>
              {rrType === 'Tariff Rate' && containerRows(rrTariffContainers)}
              {rrType === 'Contracted' && containerRows(rrContractedContainers)}
              {rrType === 'NAC' && containerRows(rrNacContainers)}
            </div>

            {/* Additional Info */}
            {(rrNote || rrSpecialRemark) && <div className="mb-2">
              <SectionHead color={accent}>Additional Information</SectionHead>
              {rrNote && row('Note', rrNote)}
              {rrSpecialRemark && row('Analysis Note', rrSpecialRemark)}
            </div>}

            {/* Review Actions */}
            <div className="mt-4 flex justify-end gap-2 border-t border-line-soft pt-4">
              <Button icon={<ArrowLeft size={14} aria-hidden="true" />} onClick={() => setMode('edit')}>
                Back to Edit
              </Button>
              <Button
                variant="primary"
                isPending={saving}
                icon={<Check size={14} aria-hidden="true" />}
                onClick={handleSave}
              >
                {saving ? 'Saving…' : 'Confirm & Save'}
              </Button>
            </div>
          </>
        })()}
      </div>
    </div>
  )
}
