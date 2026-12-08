import type { ReactNode } from "react"
import { Paperclip, ClipboardPaste, Ship } from "lucide-react"
import { linerDisplay, type Booking } from "../../../../types"
import type { WorkspaceItem } from "../types"
import { Button, ComboBox, DatePicker, Field, Input, Textarea, type ComboBoxItem } from "../../../ui"
import { labelClass } from "../../../ui/controlStyles"
import { cn } from "../../../../lib/cn"
import { SectionHead, ReleaseOrderReference, FileAttach } from "../shared/components"
import { SELECTED_TOGGLE } from "../shared/styles"
import type { StepContext } from "./context"

export function renderRecordCutoffStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    cutoffLiner, setCutoffLiner, cutoffMode, setCutoffMode, cutoffContent, setCutoffContent, cutoffFileName,
    setCutoffFileName, cutoffNotes, setCutoffNotes, cutoffSiDate, setCutoffSiDate, setCutoffBlDate, cutoffVgmDate,
    setCutoffVgmDate, cutoffFilingDate, setCutoffFilingDate, roRefCollapsed, setRoRefCollapsed, linerList,
    handleModalSubmit,
  } = stepCtx
  const coBkg = actionModal.sourceData.booking as Booking
  const coRo = coBkg.release_order_fields
  // Same entries as the old datalist: value = liner name, shown with its SCAC. ComboBox items are keyed by value, so repeats are dropped.
  const coLinerItems: ComboBoxItem[] = linerList
    .filter((l, i, all) => l.name && all.findIndex(x => x.name === l.name) === i)
    .map(l => ({ value: l.name, description: linerDisplay(l) }))
  return (
    <div className="flex flex-col gap-4">
      {/* Booking summary */}
      <div className="rounded-card border border-line-soft bg-primary-subtle px-3.5 py-2.5 text-control text-fg">
        <strong>{coBkg.customer_name}</strong> - {coBkg.origin} → {coBkg.destination}
        <div className="mt-0.5 text-fg-muted">
          {coBkg.quantity}x {coBkg.container_type} · {coBkg.shipping_line || 'No liner'}
        </div>
      </div>

      {/* Collapsible Release Order reference */}
      {coRo && <ReleaseOrderReference ro={coRo} bkg={coBkg} collapsed={roRefCollapsed} onToggle={() => setRoRefCollapsed(!roRefCollapsed)} />}

      <Field label="Shipping Line / Liner">
        {ids => <ComboBox {...ids} value={cutoffLiner} onChange={setCutoffLiner} items={coLinerItems}
          placeholder="e.g. Maersk, MSC, Hapag-Lloyd" />}
      </Field>

      {/* Paste / Upload toggle */}
      <div className="flex flex-col gap-1">
        <span id="ws-co-schedule-label" className={labelClass}>Cutoff Schedule</span>
        <div role="group" aria-labelledby="ws-co-schedule-label" className="mb-1 flex gap-2">
          <Button aria-pressed={cutoffMode === 'paste'} className={cn(cutoffMode === 'paste' && SELECTED_TOGGLE)}
            icon={<ClipboardPaste size={14} aria-hidden="true" />}
            onClick={() => setCutoffMode('paste')}>
            Paste
          </Button>
          <Button aria-pressed={cutoffMode === 'upload'} className={cn(cutoffMode === 'upload' && SELECTED_TOGGLE)}
            icon={<Paperclip size={14} aria-hidden="true" />}
            onClick={() => setCutoffMode('upload')}>
            Upload
          </Button>
        </div>
        {cutoffMode === 'paste' && (
          <Textarea aria-labelledby="ws-co-schedule-label" className="min-h-[90px] resize-y font-mono text-label leading-normal"
            value={cutoffContent} onChange={e => setCutoffContent(e.target.value)}
            placeholder="Paste vessel cutoff schedule here..." />
        )}
        {cutoffMode === 'upload' && (
          <FileAttach accept=".pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.txt" label="Choose file" fileName={cutoffFileName}
            describedBy="ws-co-schedule-label"
            onFile={file => {
              setCutoffFileName(file.name)
              const reader = new FileReader()
              reader.onload = () => setCutoffContent(reader.result as string)
              reader.readAsDataURL(file)
            }}
            onRemove={() => { setCutoffFileName(''); setCutoffContent('') }} />
        )}
      </div>

      <section className="flex flex-col gap-3">
        <SectionHead>Cutoff Dates from Liner</SectionHead>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Field label="SI/BL Cutoff Date">
            {ids => <DatePicker {...ids} value={cutoffSiDate} onChange={v => { setCutoffSiDate(v); setCutoffBlDate(v) }} />}
          </Field>
          <Field label="VGM Cutoff Date">
            {ids => <DatePicker {...ids} value={cutoffVgmDate} onChange={setCutoffVgmDate} />}
          </Field>
          <Field label="Filing Cutoff Date">
            {ids => <DatePicker {...ids} value={cutoffFilingDate} onChange={setCutoffFilingDate} />}
          </Field>
        </div>
      </section>
      <p className="m-0 text-label text-fg-muted">
        SI/BL cutoff dates trigger downstream follow-up tasks and reminders.
      </p>

      <Field label="Notes (optional)">
        {ids => <Input {...ids} value={cutoffNotes}
          onChange={e => setCutoffNotes(e.target.value)}
          placeholder="Any notes about vessel cutoff schedule..." />}
      </Field>

      {/* Submit button */}
      <div className="flex justify-end">
        <Button variant="primary" icon={<Ship size={14} aria-hidden="true" />} onClick={handleModalSubmit}>
          Record Cutoff & Push
        </Button>
      </div>
    </div>
  )
}
