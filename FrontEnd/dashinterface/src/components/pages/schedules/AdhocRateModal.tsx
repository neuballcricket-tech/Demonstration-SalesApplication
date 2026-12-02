import { useState } from 'react'
import { Loader2, Save } from 'lucide-react'
import type { AdhocRateFields } from '../../../api'
import type { OceanSchedule } from '../../../types'
import { Button, DatePicker, Field, Modal, NumberInput, Textarea } from '../../ui'

const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })

/** Input or edit the adhoc (special) rate of one searched schedule. Opened with a `key` per row, so the form starts fresh. */
export default function AdhocRateModal({ schedule, initial, saving, onClose, onSave }: {
  schedule: OceanSchedule
  /** The saved rate when editing; absent for a new one. */
  initial?: AdhocRateFields
  saving: boolean
  onClose: () => void
  onSave: (fields: AdhocRateFields) => void
}) {
  const [rate, setRate] = useState(initial ? String(initial.rate) : '')
  const [validFrom, setValidFrom] = useState(initial?.valid_from ?? '')
  const [validTo, setValidTo] = useState(initial?.valid_to ?? '')
  const [teus, setTeus] = useState(initial?.teus != null ? String(initial.teus) : '')
  const [remark, setRemark] = useState(initial?.remark ?? '')

  const incomplete = !rate || !validFrom || !validTo

  const save = () => {
    const rateVal = parseFloat(rate)
    if (isNaN(rateVal) || !validFrom || !validTo) return
    onSave({
      rate: rateVal,
      valid_from: validFrom,
      valid_to: validTo,
      ...(teus ? { teus: parseFloat(teus) } : {}),
      ...(remark.trim() ? { remark: remark.trim() } : {}),
    })
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={initial ? 'Edit Adhoc Rate' : 'Input Adhoc Rate'}
      size="sm"
      isDismissable={!saving}
      footer={
        <>
          <Button disabled={saving} onClick={onClose}>Cancel</Button>
          {/* Not disabled while saving: disabling the focused button would drop focus out of the dialog.
              The caller's in-flight guard ignores repeat presses. */}
          <Button
            variant="primary"
            disabled={incomplete}
            aria-busy={saving || undefined}
            icon={saving ? <Loader2 size={14} aria-hidden="true" className="animate-spin" /> : <Save size={14} aria-hidden="true" />}
            onClick={save}
          >
            Save Rate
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
      <Field label="Rate (USD)" required>
        {ids => <NumberInput {...ids} step="0.01" value={rate} onChange={e => setRate(e.target.value)} placeholder="e.g. 1200.00" />}
      </Field>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Field label="Valid From" required>
          {ids => <DatePicker {...ids} value={validFrom} onChange={setValidFrom} />}
        </Field>
        <Field label="Valid To" required>
          {ids => <DatePicker {...ids} value={validTo} onChange={setValidTo} />}
        </Field>
      </div>
      <Field label="TEUs (optional)">
        {ids => <NumberInput {...ids} step="1" min={0} value={teus} onChange={e => setTeus(e.target.value)} placeholder="e.g. 10" />}
      </Field>
      <Field label="Remark (optional)">
        {ids => <Textarea {...ids} rows={2} value={remark} onChange={e => setRemark(e.target.value)} placeholder="Any notes..." />}
      </Field>
    </Modal>
  )
}
