import { useState } from 'react'
import { AlertTriangle, CheckCircle2, FileDown, FileSpreadsheet } from 'lucide-react'
import { apiIngestTariffRates, apiValidateTariffRates, type BulkTariffRow } from '../../../api'
import { Badge, Button, Field, FileButton, Modal, Select, Tooltip, type Option } from '../../ui'
import { RemoveButton } from './RemoveButton'
import type { TariffSheetType } from '../../../api'

const TARIFF_SHEET_FORMATS = {
  standardized: 'Standardized',
  one_lanka: 'ONE (ONEY)',
  pil: 'PIL (PABV)',
  laec: 'LAEC',
} satisfies Record<TariffSheetType, string>
const SHEET_FORMAT_OPTIONS: Option[] = Object.entries(TARIFF_SHEET_FORMATS).map(([value, label]) => ({ value, label }))

interface RowValidation { valid: boolean; errors: string[] }

interface BulkTariffUploadProps {
  onFlash: (msg: string) => void
  /** Told when an upload or save starts and ends, so the page can keep this mode open meanwhile. */
  onBusyChange: (busy: boolean) => void
}

/** Record Rate's "Excel Upload" entry mode for tariff rates. */
export function BulkTariffUpload({ onFlash, onBusyChange }: BulkTariffUploadProps) {
  const [bulkRows, setBulkRows] = useState<BulkTariffRow[]>([])
  const [bulkValidating, setBulkValidating] = useState(false)
  const [bulkNote, setBulkNote] = useState('')
  const [bulkSheetType, setBulkSheetType] = useState<TariffSheetType>('standardized')
  const [rowValidation, setRowValidation] = useState<RowValidation[] | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [uploading, setUploading] = useState(false)

  const handleBulkFile = async (file: File) => {
    if (bulkValidating) return
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      onFlash('Choose an Excel .xlsx file')
      return
    }
    setBulkValidating(true)
    onBusyChange(true)
    setBulkRows([])
    setBulkNote('')
    setRowValidation(null)
    try {
      const validation = await apiValidateTariffRates(file)
      setBulkRows(validation.rows.map(vr => vr.data))
      setRowValidation(validation.rows.map(vr => ({ valid: vr.valid, errors: vr.errors })))
      if (validation.invalid_count === 0) {
        setBulkNote(`All ${validation.total_rows} rate(s) passed validation`)
      } else {
        setBulkNote(`${validation.valid_count} valid, ${validation.invalid_count} invalid out of ${validation.total_rows} rate(s)`)
      }
    } catch (e) {
      onFlash(`Validation failed: ${(e as Error).message}`)
    } finally {
      setBulkValidating(false)
      onBusyChange(false)
    }
  }

  const clearAll = () => {
    setBulkRows([])
    setBulkNote('')
    setRowValidation(null)
  }

  const removeBulkRow = (idx: number) => {
    setBulkRows(prev => prev.filter((_, i) => i !== idx))
    setRowValidation(prev => prev ? prev.filter((_, i) => i !== idx) : null)
  }

  const allValid = rowValidation != null && rowValidation.length > 0 && !rowValidation.some(v => !v.valid)

  const handleUpload = async () => {
    const validRows = bulkRows.filter((_, i) => rowValidation?.[i]?.valid)
    if (validRows.length === 0) return
    setUploading(true)
    onBusyChange(true)
    try {
      // TODO: Replace hardcoded emp_id with authenticated user once RBAC and SSO are integrated
      const HARDCODED_EMP_ID = 6
      const rows = validRows.map(r => ({ ...r, updated_by: HARDCODED_EMP_ID, emp_id_sales: HARDCODED_EMP_ID }))
      const result = await apiIngestTariffRates(rows)
      setConfirmOpen(false)
      clearAll()
      onFlash(`${result.inserted_count} rate(s) uploaded successfully`)
    } catch (e) {
      setConfirmOpen(false)
      onFlash(`Upload failed: ${(e as Error).message}`)
    } finally {
      setUploading(false)
      onBusyChange(false)
    }
  }

  return (
    <div className="mb-3">
      <Field label="Sheet format" className="mb-4 max-w-80">
        {ids => (
          <Select
            {...ids}
            value={bulkSheetType}
            isDisabled={bulkValidating}
            onChange={v => {
              setBulkSheetType(v as TariffSheetType)
              clearAll()
            }}
            options={SHEET_FORMAT_OPTIONS}
          />
        )}
      </Field>

      {/* Upload area */}
      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-card border-2 border-dashed border-line px-4 py-5">
        <FileSpreadsheet size={20} className="text-accent" aria-hidden="true" />
        <div>
          <div className="text-control font-semibold text-fg">Upload tariff rate spreadsheet</div>
          <div className="mt-0.5 text-label text-fg-muted">
            Rows are validated before saving. Review and confirm.
          </div>
        </div>
        <FileButton
          className="ml-auto"
          accept=".xlsx"
          isDisabled={bulkValidating}
          onSelect={files => { const f = files[0]; if (f) handleBulkFile(f) }}
        >
          Choose File
        </FileButton>
        {bulkValidating && <span className="text-control text-fg-muted">Validating...</span>}
        {bulkNote && <span className="text-control text-accent">{bulkNote}</span>}
      </div>
      <div className="-mt-3 mb-3 flex justify-end">
        <a
          href="/tariff_rates_template.xlsx"
          download="tariff_rates_template.xlsx"
          className="flex items-center gap-1 text-label font-semibold text-primary"
        >
          <FileDown size={12} aria-hidden="true" /> Download standard template
        </a>
      </div>

      {/* Preview table */}
      {bulkRows.length > 0 && (
        <>
          <div className="mb-3 flex items-center gap-3">
            <strong className="text-body text-fg">Preview ({bulkRows.length} rates)</strong>
            {rowValidation && (
              <>
                <Badge tone="success">{rowValidation.filter(v => v.valid).length} valid</Badge>
                {rowValidation.some(v => !v.valid) && (
                  <Badge tone="danger">{rowValidation.filter(v => !v.valid).length} invalid</Badge>
                )}
              </>
            )}
            <div className="ml-auto flex gap-2">
              <Button size="sm" disabled={bulkValidating || uploading} onClick={clearAll}>
                Clear
              </Button>
              {allValid && (
                <Button size="sm" variant="primary" disabled={bulkValidating || uploading} onClick={() => setConfirmOpen(true)}>
                  Upload {bulkRows.length} Rate(s)
                </Button>
              )}
            </div>
          </div>
          <div className="overflow-x-auto rounded-card border border-line-soft">
            <table className="w-full border-collapse text-control">
              <thead>
                <tr className="border-b border-line-soft bg-canvas">
                  {['#', 'Origin', 'Destination', 'Liner', 'Trade Lane', 'Container', 'Rate', 'Curr', 'Valid From', 'Valid To', 'Free Time', 'Weight', 'Note', 'Status', ''].map((h, i) => (
                    <th key={i} className="px-2 py-2 text-left font-semibold whitespace-nowrap text-fg-muted">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bulkRows.map((r, i) => {
                  const v = rowValidation?.[i]
                  const isInvalid = v && !v.valid
                  return (
                    <tr key={i} className={`border-b border-line-soft ${isInvalid ? 'bg-danger-bg text-fg' : 'text-fg'}`}>
                      <td className="px-2 py-1 text-fg-muted">{i + 1}</td>
                      <td className="px-2 py-1">{r.origin}</td>
                      <td className="px-2 py-1">{r.destination}</td>
                      <td className="px-2 py-1">{r.liner}</td>
                      <td className="px-2 py-1">{r.trade_lane}</td>
                      <td className="px-2 py-1">{r.container_type}</td>
                      <td className="px-2 py-1 font-semibold">{r.rate}</td>
                      <td className="px-2 py-1">{r.currency}</td>
                      <td className="px-2 py-1">{r.valid_from}</td>
                      <td className="px-2 py-1">{r.valid_to}</td>
                      <td className="px-2 py-1">{r.free_time || '-'}</td>
                      <td className="px-2 py-1">{r.max_weight ?? '-'}</td>
                      <td className="max-w-[120px] truncate px-2 py-1">{r.note || '-'}</td>
                      <td className="px-2 py-1">
                        {v && (v.valid
                          ? <CheckCircle2 size={16} className="text-success" aria-label="Valid" />
                          : <Tooltip content={v.errors.join('; ')} placement="left">
                              <span className="flex items-center gap-1">
                                <AlertTriangle size={16} className="shrink-0 text-danger" aria-label="Invalid" />
                                <span className="max-w-[160px] truncate text-label text-danger">{v.errors[0]}</span>
                              </span>
                            </Tooltip>
                        )}
                      </td>
                      <td className="px-2 py-1">
                        <RemoveButton size="sm" label={`Remove row ${i + 1}`} disabled={bulkValidating} onClick={() => removeBulkRow(i)} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Confirm upload modal */}
      <Modal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        isDismissable={!uploading}
        title="Confirm Upload"
        size="sm"
        footer={
          <>
            <Button disabled={uploading} onClick={() => setConfirmOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={uploading} onClick={handleUpload}>
              {uploading ? 'Uploading\u2026' : 'Upload'}
            </Button>
          </>
        }
      >
        <p className="text-body text-fg">
          All {bulkRows.length} rate(s) passed validation and will be uploaded.
        </p>
      </Modal>
    </div>
  )
}
