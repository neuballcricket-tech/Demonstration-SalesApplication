import { useState } from 'react'
import { FileDown, FileSpreadsheet, Upload } from 'lucide-react'
import { apiIngestTariffRates, apiUploadBulkTariffRates, type BulkTariffRow, type BulkTariffUploadResult, type TariffSheetType } from '../../../api'
import { Button, Field, FileButton, Select, type Option } from '../../ui'
import { RemoveButton } from './RemoveButton'

const TARIFF_SHEET_FORMATS = {
  standardized: 'Standardized',
  one_lanka: 'ONE (ONEY)',
  pil: 'PIL (PABV)',
  laec: 'LAEC',
} satisfies Record<TariffSheetType, string>
const SHEET_FORMAT_OPTIONS: Option[] = Object.entries(TARIFF_SHEET_FORMATS).map(([value, label]) => ({ value, label }))

interface BulkTariffUploadProps {
  onFlash: (msg: string) => void
  onGoBack: () => void
  /** Told when an upload or save starts and ends, so the page can keep this mode open meanwhile. */
  onBusyChange: (busy: boolean) => void
}

/** Record Rate's "Excel Upload" entry mode for tariff rates. */
export function BulkTariffUpload({ onFlash, onGoBack, onBusyChange }: BulkTariffUploadProps) {
  const [bulkRows, setBulkRows] = useState<BulkTariffRow[]>([])
  const [bulkUploading, setBulkUploading] = useState(false)
  const [bulkSaving, setBulkSaving] = useState(false)
  const [bulkNote, setBulkNote] = useState('')
  const [bulkResult, setBulkResult] = useState<BulkTariffUploadResult | null>(null)
  const [bulkSheetType, setBulkSheetType] = useState<TariffSheetType>('standardized')
  const bulkBusy = bulkUploading || bulkSaving

  const showBulkResult = (result: BulkTariffUploadResult) => {
    setBulkRows([])
    setBulkNote('')
    setBulkResult(result)
  }

  // Standardized sheets are saved on upload; the liner formats come back as rows to review first
  const handleBulkFile = async (file: File) => {
    if (bulkBusy) return
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      onFlash('Choose an Excel .xlsx file')
      return
    }
    setBulkUploading(true)
    onBusyChange(true)
    setBulkRows([])
    setBulkNote('')
    setBulkResult(null)
    try {
      const result = await apiUploadBulkTariffRates(file, bulkSheetType)
      if ('inserted_count' in result) {
        showBulkResult(result)
        return
      }
      if (bulkSheetType === 'standardized') throw new Error('Expected an upload result from the server')
      const rows = Array.isArray(result) ? result : result.rows
      if (!Array.isArray(rows)) throw new Error('The server did not return rows to review')
      setBulkRows(rows)
      setBulkNote(rows.length ? `${rows.length} rate(s) ready for review` : 'No tariff rates found in that file')
    } catch (e) {
      onFlash(`Tariff upload failed: ${(e as Error).message}`)
    } finally {
      setBulkUploading(false)
      onBusyChange(false)
    }
  }

  const handleBulkSave = async () => {
    if (bulkBusy || bulkRows.length === 0) return
    setBulkSaving(true)
    onBusyChange(true)
    try {
      showBulkResult(await apiIngestTariffRates(bulkRows))
    } catch (e) {
      onFlash(`Bulk save failed: ${(e as Error).message}`)
    } finally {
      setBulkSaving(false)
      onBusyChange(false)
    }
  }

  const removeBulkRow = (idx: number) => setBulkRows(prev => prev.filter((_, i) => i !== idx))

  return (
    <div className="mb-3">
      <Field label="Sheet format" className="mb-4 max-w-80">
        {ids => (
          <Select
            {...ids}
            value={bulkSheetType}
            isDisabled={bulkBusy}
            onChange={v => {
              setBulkSheetType(v as TariffSheetType)
              setBulkRows([])
              setBulkNote('')
              setBulkResult(null)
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
            {bulkSheetType === 'standardized' ? 'Valid rows are saved on upload.' : 'Review extracted rows before saving.'}
          </div>
        </div>
        <FileButton
          className="ml-auto"
          accept=".xlsx"
          isDisabled={bulkBusy}
          onSelect={files => { const f = files[0]; if (f) handleBulkFile(f) }}
        >
          Choose File
        </FileButton>
        {bulkUploading && <span className="text-control text-fg-muted">Uploading...</span>}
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

      {bulkResult && (
        <div role="status" className="mb-4 text-control text-fg">
          <strong>{bulkResult.inserted_count} saved, {bulkResult.failed_count} failed</strong>
          {bulkResult.failed_rows?.length > 0 && (
            <ul className="mt-1 mb-0 pl-5">
              {bulkResult.failed_rows.map(({ row, errors }) => (
                <li key={row}>Row {row} - {errors.map(error => [error.loc?.join('.'), error.msg].filter(Boolean).join(': ')).join('; ')}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Preview table */}
      {bulkRows.length > 0 && (
        <>
          <div className="mb-3 flex items-center gap-3">
            <strong className="text-body text-fg">Preview ({bulkRows.length} rates)</strong>
            <Button size="sm" className="ml-auto" disabled={bulkBusy} onClick={() => { setBulkRows([]); setBulkNote('') }}>
              Clear
            </Button>
          </div>
          <div className="overflow-x-auto rounded-card border border-line-soft">
            <table className="w-full border-collapse text-control">
              <thead>
                <tr className="border-b border-line-soft bg-canvas">
                  {['#', 'Origin', 'Destination', 'Liner', 'Trade Lane', 'Container', 'Rate', 'Curr', 'Valid From', 'Valid To', 'Free Time', 'Weight', 'Note', ''].map((h, i) => (
                    <th key={i} className="px-2 py-2 text-left font-semibold whitespace-nowrap text-fg-muted">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bulkRows.map((r, i) => (
                  <tr key={i} className="border-b border-line-soft text-fg">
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
                      <RemoveButton size="sm" label={`Remove row ${i + 1}`} disabled={bulkBusy} onClick={() => removeBulkRow(i)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Save button */}
          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={onGoBack}>Cancel</Button>
            <Button
              variant="primary"
              isPending={bulkSaving}
              icon={<Upload size={14} aria-hidden="true" />}
              disabled={bulkBusy || bulkRows.length === 0}
              onClick={handleBulkSave}
            >
              {bulkSaving ? 'Saving...' : `Save ${bulkRows.length} Tariff Rate(s)`}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
