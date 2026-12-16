import { useState } from 'react'
import { Loader2, Plus, Save, X } from 'lucide-react'
import type { AdhocRateFields } from '../../../api'
import type { OceanSchedule } from '../../../types'
import { CONTAINER_TYPES, CONTAINER_TYPE_LABELS } from '../../../types'
import { Button, DatePicker, Field, Modal, NumberInput, Textarea } from '../../ui'

const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })

interface AdhocRateLine {
  container_type: string
  rate: string
  valid_from: string
  valid_to: string
  teus: string
  remark: string
}

const emptyLine = (): AdhocRateLine => ({
  container_type: '',
  rate: '',
  valid_from: '',
  valid_to: '',
  teus: '',
  remark: '',
})

const fromFields = (f: AdhocRateFields): AdhocRateLine => ({
  container_type: f.container_type ?? '',
  rate: String(f.rate),
  valid_from: f.valid_from,
  valid_to: f.valid_to,
  teus: f.teus != null ? String(f.teus) : '',
  remark: f.remark ?? '',
})

/** Input or edit adhoc rates (one per container type) for a searched schedule. */
export default function AdhocRateModal({ schedule, initial, saving, onClose, onSave }: {
  schedule: OceanSchedule
  /** Saved rates when editing; absent for a new entry. */
  initial?: AdhocRateFields[]
  saving: boolean
  onClose: () => void
  onSave: (fields: AdhocRateFields[]) => void
}) {
  const [lines, setLines] = useState<AdhocRateLine[]>(
    initial && initial.length > 0 ? initial.map(fromFields) : [emptyLine()],
  )

  const updateLine = (idx: number, patch: Partial<AdhocRateLine>) =>
    setLines(prev => prev.map((l, i) => i === idx ? { ...l, ...patch } : l))

  const removeLine = (idx: number) =>
    setLines(prev => prev.filter((_, i) => i !== idx))

  const addLine = () => setLines(prev => [...prev, emptyLine()])

  // Validation
  const usedTypes = lines.map(l => l.container_type)
  const hasDuplicateTypes = usedTypes.some((t, i) => t && usedTypes.indexOf(t) !== i)
  const incomplete = lines.length === 0
    || lines.some(l => !l.container_type || !l.rate || !l.valid_from || !l.valid_to)
    || hasDuplicateTypes

  const save = () => {
    if (incomplete) return
    const result: AdhocRateFields[] = lines.map(l => ({
      rate: parseFloat(l.rate),
      valid_from: l.valid_from,
      valid_to: l.valid_to,
      container_type: l.container_type,
      ...(l.teus ? { teus: parseFloat(l.teus) } : {}),
      ...(l.remark.trim() ? { remark: l.remark.trim() } : {}),
    }))
    onSave(result)
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={initial && initial.length > 0 ? 'Edit Adhoc Rates' : 'Input Adhoc Rates'}
      size="lg"
      isDismissable={!saving}
      footer={
        <>
          <Button disabled={saving} onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={incomplete}
            aria-busy={saving || undefined}
            icon={saving ? <Loader2 size={14} aria-hidden="true" className="animate-spin" /> : <Save size={14} aria-hidden="true" />}
            onClick={save}
          >
            Save Rates
          </Button>
        </>
      }
    >
      <p className="m-0 text-label text-fg-muted">
        {schedule.carrierName || schedule.scac || '-'}
        {' - '}
        {schedule.vesselName || '-'}
        {schedule.voyageNumber ? ` / ${schedule.voyageNumber}` : ''}
      </p>
      <p className="m-0 text-label text-fg-muted">
        {schedule.originCityName || schedule.originUnloc || '-'}
        {' → '}
        {schedule.destinationCityName || schedule.destinationUnloc || '-'}
        {schedule.originDepartureDate ? ` · ETD ${fmtDate(schedule.originDepartureDate)}` : ''}
      </p>

      <div className="flex flex-col gap-3 mt-1">
        {lines.map((line, idx) => {
          const isDuplicate = line.container_type
            && usedTypes.indexOf(line.container_type) !== idx
          return (
            <div key={idx} className="rounded-card border border-line p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-label font-semibold text-fg-muted">
                  Rate {idx + 1}
                </span>
                {lines.length > 1 && (
                  <button
                    type="button"
                    className="inline-flex items-center border-0 bg-transparent p-0.5 text-fg-muted hover:text-danger"
                    aria-label={`Remove rate ${idx + 1}`}
                    onClick={() => removeLine(idx)}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-x-3 gap-y-2">
                <Field label="Container Type" required>
                  {ids => (
                    <select
                      {...ids}
                      value={line.container_type}
                      onChange={e => updateLine(idx, { container_type: e.target.value })}
                      className="ui-control w-full rounded-control border border-line bg-surface px-2 text-control text-fg h-8"
                    >
                      <option value="">Select...</option>
                      {CONTAINER_TYPES.map(c => (
                        <option key={c} value={c}>{CONTAINER_TYPE_LABELS[c]}</option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label="Rate (USD)" required>
                  {ids => <NumberInput {...ids} step="0.01" value={line.rate} onChange={e => updateLine(idx, { rate: e.target.value })} placeholder="e.g. 1200.00" />}
                </Field>
                <Field label="TEUs">
                  {ids => <NumberInput {...ids} step="1" min={0} value={line.teus} onChange={e => updateLine(idx, { teus: e.target.value })} placeholder="e.g. 10" />}
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                <Field label="Valid From" required>
                  {ids => <DatePicker {...ids} value={line.valid_from} onChange={v => updateLine(idx, { valid_from: v })} />}
                </Field>
                <Field label="Valid To" required>
                  {ids => <DatePicker {...ids} value={line.valid_to} onChange={v => updateLine(idx, { valid_to: v })} />}
                </Field>
              </div>
              <Field label="Remark">
                {ids => <Textarea {...ids} rows={1} value={line.remark} onChange={e => updateLine(idx, { remark: e.target.value })} placeholder="Any notes..." />}
              </Field>
              {isDuplicate && (
                <p className="m-0 text-label text-danger">Duplicate container type — each type can only appear once.</p>
              )}
            </div>
          )
        })}
      </div>

      <Button
        size="sm"
        icon={<Plus size={14} aria-hidden="true" />}
        onClick={addLine}
        className="mt-1"
      >
        Add Container Rate
      </Button>
    </Modal>
  )
}
