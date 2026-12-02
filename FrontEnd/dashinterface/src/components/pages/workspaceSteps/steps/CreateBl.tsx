import type { ReactNode } from "react"
import { FileText, X, Search } from "lucide-react"
import { Button, Checkbox, DatePicker, Field, Input, Select, Textarea, Tooltip } from "../../../ui"
import { cn } from "../../../../lib/cn"
import { hasReceivedReleaseOrder } from "../../../../types"
import { StepHeader, CollapsibleHead } from "../shared/components"
import type { StepContext } from "./context"

export function renderCreateBlStep(stepCtx: StepContext): ReactNode {
  const {
    hblField, setHblField, hblCollapsed, toggleHblSection, mblField, setMblField, setMblContainers, mblSelectedHblIds,
    setMblSelectedHblIds, mblHblSearch, setMblHblSearch, formNote, setFormNote, bookings, handleModalSubmit,
  } = stepCtx
  // Helper: input field
  const cbInput = (form: 'mbl' | 'hbl', label: string, key: string, opts?: { placeholder?: string; readOnly?: boolean; span2?: boolean; type?: string }) => (
    <Field label={label} className={cn(opts?.span2 && 'col-span-full')}>
      {ids => opts?.type === 'date'
        ? <DatePicker {...ids} value={form === 'mbl' ? mblField(key) : hblField(key)}
          onChange={v => form === 'mbl' ? setMblField(key, v) : setHblField(key, v)} />
        : <Input {...ids} type={opts?.type || 'text'}
          value={form === 'mbl' ? mblField(key) : hblField(key)}
          onChange={e => form === 'mbl' ? setMblField(key, e.target.value) : setHblField(key, e.target.value)}
          placeholder={opts?.placeholder || ''} readOnly={opts?.readOnly} className={cn(opts?.readOnly && 'bg-canvas')} />}
    </Field>
  )
  // Helper: textarea field
  const cbTextarea = (form: 'mbl' | 'hbl', label: string, key: string, rows: number, placeholder?: string) => (
    <Field label={label} className="col-span-full">
      {ids => <Textarea {...ids} rows={rows} className="resize-y"
        value={form === 'mbl' ? mblField(key) : hblField(key)}
        onChange={e => form === 'mbl' ? setMblField(key, e.target.value) : setHblField(key, e.target.value)}
        placeholder={placeholder || ''} />}
    </Field>
  )
  // Helper: select field
  const cbSelect = (form: 'mbl' | 'hbl', label: string, key: string, options: string[]) => (
    <Field label={label}>
      {ids => <Select {...ids} value={form === 'mbl' ? mblField(key) : hblField(key)}
        onChange={v => form === 'mbl' ? setMblField(key, v) : setHblField(key, v)}
        options={options.map(o => ({ value: o, label: o || '-' }))} />}
    </Field>
  )
  // Helper: accordion section heading
  const cbHead = (sectionId: string, title: string, hint?: string) => (
    <CollapsibleHead title={title} hint={hint} collapsed={!!hblCollapsed[sectionId]} onToggle={() => toggleHblSection(sectionId)} />
  )
  const cbCell = 'truncate rounded-control border border-line-soft bg-canvas px-1 py-0.5'
  const cbTableGrid = 'grid min-w-[700px] grid-cols-[100px_120px_90px_80px_70px_70px_70px_60px_1fr] gap-1'

  // Gather all bookings with HBLs that don't yet have an MBL
  const availableHblBookings = bookings.filter(b =>
    b.house_bl_created && !b.master_bl_recorded &&
    hasReceivedReleaseOrder(b.status)
  )
  const searchLower = mblHblSearch.toLowerCase()
  const filteredHblBookings = mblHblSearch
    ? availableHblBookings.filter(b =>
        b.customer_name.toLowerCase().includes(searchLower) ||
        (b.house_bl_number || '').toLowerCase().includes(searchLower) ||
        b.id.toLowerCase().includes(searchLower) ||
        b.destination.toLowerCase().includes(searchLower) ||
        b.origin.toLowerCase().includes(searchLower)
      )
    : availableHblBookings
  const selectedHblBookings = bookings.filter(b => mblSelectedHblIds.includes(b.id))

  const toggleHblSelection = (bookingId: string) => {
    setMblSelectedHblIds(prev => {
      const next = prev.includes(bookingId)
        ? prev.filter(id => id !== bookingId)
        : [...prev, bookingId]
      // Rebuild B/L table from newly selected bookings
      const selectedBkgs = bookings.filter(b => next.includes(b.id))
      if (selectedBkgs.length > 0) {
        setMblContainers(selectedBkgs.map(b => ({
          containerNo: b.house_bl_number || '',
          containerType: 'GENERAL',
          sealNo: '',
          poNumber: String(b.quantity || 1),
          hsCode: b.destination || '',
          description: b.house_bl_shipper || b.customer_name || '',
          grossWeight: '',
          cbm: '',
        })))
      } else {
        setMblContainers([{ containerNo: '', containerType: 'GENERAL', sealNo: '', poNumber: '', hsCode: '', description: '', grossWeight: '', cbm: '' }])
      }
      return next
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <StepHeader title="MASTER BILL OF LADING" subtitle={`${mblSelectedHblIds.length} HBL(s) selected`} />

      {/* HBL Search & Select Panel */}
      <div className="overflow-hidden rounded-card border border-line-soft">
        <div className="flex items-center gap-2 border-b border-line-soft bg-canvas px-3 py-2">
          <Search size={14} className="shrink-0 text-fg-muted" aria-hidden="true" />
          <Input aria-label="Search HBLs" className="flex-1"
            value={mblHblSearch} onChange={e => setMblHblSearch(e.target.value)}
            placeholder="Search HBLs by customer, BL number, booking ID, origin, destination..." />
          {mblHblSearch && (
            <Tooltip content="Clear search">
              <Button variant="ghost" className="w-8 px-0" aria-label="Clear search"
                icon={<X size={14} aria-hidden="true" />} onClick={() => setMblHblSearch('')} />
            </Tooltip>
          )}
        </div>
        <div className="max-h-[200px] overflow-y-auto">
          {filteredHblBookings.length === 0 ? (
            <div className="px-3 py-4 text-center text-label text-fg-muted">
              {mblHblSearch ? 'No HBLs match your search.' : 'No HBLs available for MBL assignment.'}
            </div>
          ) : filteredHblBookings.map(hb => {
            const isSelected = mblSelectedHblIds.includes(hb.id)
            return (
              <div key={hb.id} className={cn('border-b border-line-soft last:border-b-0', isSelected && 'bg-primary-subtle')}>
                <Checkbox checked={isSelected} onChange={() => toggleHblSelection(hb.id)} className="flex w-full gap-2.5 px-3 py-2">
                  <span className="flex min-w-0 flex-1 flex-col gap-px">
                    <span className={cn('font-semibold', isSelected ? 'text-primary' : 'text-fg')}>
                      {hb.house_bl_number || hb.id} - {hb.customer_name}
                    </span>
                    <span className="text-label text-fg-muted">
                      {hb.origin} → {hb.destination} · {hb.quantity}x {hb.container_type} · {hb.shipping_line || 'No liner'}
                    </span>
                  </span>
                </Checkbox>
              </div>
            )
          })}
        </div>
        {selectedHblBookings.length > 0 && (
          <div className="border-t border-line-soft bg-primary-subtle px-3 py-1.5 text-label font-semibold text-primary">
            Selected: {selectedHblBookings.map(b => b.house_bl_number || b.id).join(', ')}
          </div>
        )}
      </div>

      {/* ===== MBL FORM - 3 Sections ===== */}

      {/* Section 1: Job Header & Routing Information */}
      <section className="flex flex-col gap-3">
        {cbHead('mbl-jobheader', 'Job Header & Routing', 'Job, vessel & routing details')}
        {!hblCollapsed['mbl-jobheader'] && (
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              {cbInput('mbl', 'Job #', 'jobNumber', { placeholder: 'Job reference number' })}
              {cbInput('mbl', 'Vessel / Voy', 'vesselVoyage', { placeholder: 'e.g. EVER GIVEN / 1234N' })}
              {cbInput('mbl', 'ETA LKCMB (POL)', 'etaPol', { type: 'date' })}
              {cbInput('mbl', 'SOB Colombo, Sri Lanka', 'sobDate', { type: 'date' })}
              {cbInput('mbl', 'Warehouse', 'warehouse')}
              {cbInput('mbl', 'Yard / Depot', 'yardDepot')}
              {cbInput('mbl', 'FCL Cut Off', 'fclCutOff', { type: 'date' })}
              {cbInput('mbl', 'No. of CNTR & Type', 'noOfCntrType', { placeholder: 'e.g. 2x 40HC' })}
              {cbInput('mbl', 'Remarks', 'remarks', { span2: true })}
              {cbInput('mbl', 'Destination', 'destination')}
              {cbInput('mbl', 'ETA Destination', 'etaDestination', { type: 'date' })}
              {cbInput('mbl', 'Destination Agent', 'destinationAgent')}
              {cbInput('mbl', 'Carrier', 'carrier')}
              {cbInput('mbl', 'Carrier Ref #', 'carrierRef')}
              {cbInput('mbl', 'Exchange Rate', 'exchangeRate', { type: 'number', placeholder: '0.00' })}
              {cbSelect('mbl', 'Type', 'mblType', ['', 'FCL', 'LCL', 'BREAK BULK', 'RORO'])}
              {cbInput('mbl', 'ETD Date', 'etdDate', { type: 'date' })}
          </div>
        )}
      </section>

      {/* Section 2: B/L Table (auto-populated from selected HBLs) */}
      <section className="flex flex-col gap-3">
        {cbHead('mbl-bltable', 'B/L Table', `${selectedHblBookings.length} HBL(s)`)}
        {!hblCollapsed['mbl-bltable'] && (
          selectedHblBookings.length === 0 ? (
            <div className="rounded-card border border-dashed border-line bg-canvas px-3 py-4 text-center text-label text-fg-muted">
              Select one or more HBLs above to populate this table.
            </div>
          ) : (
            <div className="overflow-x-auto text-label">
              <div className={cn(cbTableGrid, 'mb-1 font-semibold text-fg-muted')}>
                <span>BL No.</span><span>Shipper</span><span>Final Dest</span><span>Cargo Type</span><span>No. of Pkgs</span><span>Pkg Type</span><span>GW (kg)</span><span>CBM</span><span>Container / Seal</span>
              </div>
              {selectedHblBookings.map((hb) => (
                <div key={hb.id} className={cn(cbTableGrid, 'mb-1 text-fg')}>
                  <div className={cbCell} title={hb.house_bl_number || hb.id}>{hb.house_bl_number || hb.id}</div>
                  <div className={cbCell} title={hb.house_bl_shipper || hb.customer_name}>{hb.house_bl_shipper || hb.customer_name}</div>
                  <div className={cbCell}>{hb.destination}</div>
                  <div className={cbCell}>General</div>
                  <div className={cbCell}>{hb.quantity || 1}</div>
                  <div className={cbCell}>{hb.container_type}</div>
                  <div className={cbCell}>-</div>
                  <div className={cbCell}>-</div>
                  <div className={cbCell}>-</div>
                </div>
              ))}
            </div>
          )
        )}
      </section>

      {/* Section 3: Carrier B/L Instructions */}
      <section className="flex flex-col gap-3">
        {cbHead('mbl-carrierins', 'Carrier B/L Instructions', 'Carrier draft details')}
        {!hblCollapsed['mbl-carrierins'] && (
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              {cbInput('mbl', 'Carrier BL Ins. Reference', 'carrierBlInsRef')}
              {cbSelect('mbl', 'Category', 'category', ['', 'CUSTOMER', 'FORWARDER'])}
              {cbSelect('mbl', 'Master B/L Type', 'masterBlType', ['', 'ORIGINAL', 'SEAWAY BILL', 'EXPRESS RELEASE', 'TELEX RELEASE'])}
              {cbInput('mbl', 'Shipper Name *', 'shipperName')}
              {cbTextarea('mbl', 'Shipper Address (incl. Tel & Fax)', 'shipperAddress', 3, 'Full address with telephone and fax')}
              {cbInput('mbl', 'Consignee Name *', 'consigneeName')}
              {cbTextarea('mbl', 'Consignee Address (incl. Tel & Fax)', 'consigneeAddress', 3, 'Full address with telephone and fax')}
              {cbInput('mbl', 'Notify Party', 'notifyParty')}
              {cbTextarea('mbl', 'Notify Address (incl. Tel & Fax)', 'notifyAddress', 3, 'Full address with telephone and fax')}
              {cbInput('mbl', 'Detention Days', 'detentionDays')}
            <div className="col-span-full flex items-center gap-6">
              <Checkbox checked={mblField('displayOnCarrierDraft') === 'true'}
                onChange={checked => setMblField('displayOnCarrierDraft', checked ? 'true' : '')}>
                Display on Carrier Draft
              </Checkbox>
              <Checkbox checked={mblField('displayContainerNumbers') === 'true'}
                onChange={checked => setMblField('displayContainerNumbers', checked ? 'true' : '')}>
                Display Container Numbers
              </Checkbox>
            </div>
          </div>
        )}
      </section>

      {/* Notes */}
      <Field label="Notes (optional)">
        {ids => <Input {...ids} value={formNote}
          onChange={e => setFormNote(e.target.value)} placeholder="Internal notes..." />}
      </Field>

      {/* Submit (this step renders inline only, so it needs its own button) */}
      {(() => {
        const blDisabled = !mblField('shipperName').trim() || !mblField('consigneeName').trim()
        return (
          <div className="flex justify-end">
            <Button variant="primary" onClick={handleModalSubmit} disabled={blDisabled}
              icon={<FileText size={14} aria-hidden="true" />}>
              Record Master BL
            </Button>
          </div>
        )
      })()}
    </div>
  )
}
