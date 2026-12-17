import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { AlertTriangle, CheckCircle2, FileDown, FileSpreadsheet } from 'lucide-react'
import {
  apiCreateRateUpload, apiDiscardRateUpload, apiGetRateUpload, apiIngestTariffRates, apiListOpenRateUploads, apiRetryRateUpload, apiValidateTariffRates,
  type BulkTariffRow, type RateUploadStatus,
} from '../../../api'
import type { LinerRecord, TradeLaneRecord } from '../../../types'
import { Badge, Button, Field, FileButton, Modal, Select, Tooltip, type Option } from '../../ui'
import { RateUploadReview } from './RateUploadReview'
import { ReadingPanel } from './ReadingPanel'
import { RemoveButton } from './RemoveButton'

type SheetFormat = 'standardized' | 'carrier'
const SHEET_FORMAT_OPTIONS: Option[] = [
  { value: 'standardized', label: 'Standardized template' },
  { value: 'carrier', label: 'Carrier file (AI reads it)' },
]
const POLL_MS = 3000
const POLL_RETRY_MS = 5000

interface RowValidation { valid: boolean; errors: string[] }

interface BulkTariffUploadProps {
  onFlash: (msg: string) => void
  /** Told when an upload or save starts and ends, so the page can keep this mode open meanwhile. */
  onBusyChange: (busy: boolean) => void
  linerList: LinerRecord[]
  tradeLanes: TradeLaneRecord[]
  /** A carrier upload to open on arrival. */
  openUploadId?: number
}

/** Record Rate's "Excel Upload" entry mode for tariff rates. */
export function BulkTariffUpload({ onFlash, onBusyChange, linerList, tradeLanes, openUploadId }: BulkTariffUploadProps) {
  const [format, setFormat] = useState<SheetFormat>(openUploadId ? 'carrier' : 'standardized')
  const [uploading, setUploading] = useState(false)
  // Standardized template: validated first, saved after the user confirms
  const [bulkRows, setBulkRows] = useState<BulkTariffRow[]>([])
  const [bulkValidating, setBulkValidating] = useState(false)
  const [bulkNote, setBulkNote] = useState('')
  const [rowValidation, setRowValidation] = useState<RowValidation[] | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  // Carrier files
  const [linerId, setLinerId] = useState('')
  const [job, setJob] = useState<RateUploadStatus | null>(null)
  const [openUploads, setOpenUploads] = useState<RateUploadStatus[]>([])
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // The upload open here is kept in the address (?upload=), so a reload opens it again
  const [, setSearchParams] = useSearchParams()
  const keepInAddress = (uploadId: number | null) => setSearchParams(p => {
    const next = new URLSearchParams(p)
    if (uploadId == null) next.delete('upload')
    else if (next.get('upload') !== String(uploadId)) next.set('upload', String(uploadId))
    else return p
    next.delete('sheet')
    return next
  }, { replace: true })

  const linerOptions: Option[] = linerList.map(l => ({ value: String(l.lin_id), label: l.name }))
  const linerName = (id: number) => linerList.find(l => l.lin_id === id)?.name ?? `Liner ${id}`

  const refreshOpen = () => apiListOpenRateUploads().then(setOpenUploads).catch(() => setOpenUploads([]))
  useEffect(() => { if (format === 'carrier') refreshOpen() }, [format])
  useEffect(() => () => { if (pollTimer.current) clearTimeout(pollTimer.current) }, [])

  // Poll a carrier upload until the AI has read it (review) or it failed. A failed check (a dropped connection) is
  // retried after a pause rather than leaving the screen waiting forever; the user is told once.
  const watch = (status: RateUploadStatus) => {
    setJob(status)
    keepInAddress(status.upload_id)
    if (pollTimer.current) clearTimeout(pollTimer.current)
    if (status.status === 'queued' || (status.status === 'processing' && !status.stale)) {
      onBusyChange(true)
      const check = (delay: number, failed: boolean) => {
        pollTimer.current = setTimeout(() => {
          apiGetRateUpload(status.upload_id).then(watch).catch(e => {
            if (!failed) onFlash(`Could not check the upload (${(e as Error).message}). Still trying…`)
            check(POLL_RETRY_MS, true)
          })
        }, delay)
      }
      check(POLL_MS, false)
    } else {
      onBusyChange(false)
    }
  }

  useEffect(() => {
    if (openUploadId && openUploadId !== job?.upload_id) apiGetRateUpload(openUploadId).then(watch).catch(e => onFlash(`Could not open the upload: ${(e as Error).message}`))
  }, [openUploadId]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleBulkFile = async (file: File) => {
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

  const handleFile = async (file: File) => {
    if (uploading || bulkValidating) return
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      onFlash('Choose an Excel .xlsx file')
      return
    }
    if (format === 'carrier' && !linerId) {
      onFlash('Choose the carrier this file is from')
      return
    }
    if (format === 'standardized') return handleBulkFile(file)
    setUploading(true)
    onBusyChange(true)
    try {
      watch(await apiCreateRateUpload(file, Number(linerId)))
    } catch (e) {
      onFlash(`Tariff upload failed: ${(e as Error).message}`)
      onBusyChange(false)
    } finally {
      setUploading(false)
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

  const finishReview = () => {
    setJob(null)
    keepInAddress(null)
    refreshOpen()
  }

  if (job?.status === 'review') {
    return (
      <div className="mb-3">
        <div className="mb-3 flex items-center gap-3">
          <Button size="sm" onClick={finishReview}>Back to uploads</Button>
        </div>
        <RateUploadReview uploadId={job.upload_id} carrierName={linerName(job.lin_id)} tradeLanes={tradeLanes} onFlash={onFlash} onDone={finishReview} />
      </div>
    )
  }

  const busy = uploading || bulkValidating || job?.status === 'queued' || job?.status === 'processing'
  return (
    <div className="mb-3">
      <div className="mb-4 grid max-w-[640px] grid-cols-2 gap-x-4">
        <Field label="Sheet format">
          {ids => (
            <Select {...ids} value={format} isDisabled={busy} options={SHEET_FORMAT_OPTIONS}
              onChange={v => { setFormat(v as SheetFormat); clearAll(); setJob(null) }} />
          )}
        </Field>
        {format === 'carrier' && (
          <Field label="Carrier">
            {ids => <Select {...ids} value={linerId} isDisabled={busy} options={linerOptions} onChange={setLinerId} placeholder="- Select carrier -" />}
          </Field>
        )}
      </div>

      {/* Upload area */}
      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-card border-2 border-dashed border-line px-4 py-5">
        <FileSpreadsheet size={20} className="text-accent" aria-hidden="true" />
        <div>
          <div className="text-control font-semibold text-fg">Upload tariff rate spreadsheet</div>
          <div className="mt-0.5 text-label text-fg-muted">
            {format === 'standardized'
              ? 'Rows are validated before saving. Review and confirm.'
              : 'Upload the file as the carrier sent it. The AI reads every sheet; you review what is flagged before anything is saved.'}
          </div>
        </div>
        <FileButton className="ml-auto" accept=".xlsx" isDisabled={busy} onSelect={files => { const f = files[0]; if (f) handleFile(f) }}>
          Choose File
        </FileButton>
        {uploading && format === 'carrier' && <span className="text-control text-fg-muted">Uploading...</span>}
        {bulkValidating && <span className="text-control text-fg-muted">Validating...</span>}
        {format === 'standardized' && bulkNote && <span className="text-control text-accent">{bulkNote}</span>}
      </div>
      {format === 'standardized' && (
        <div className="-mt-3 mb-3 flex justify-end">
          <a href="/tariff_rates_template.xlsx" download="tariff_rates_template.xlsx" className="flex items-center gap-1 text-label font-semibold text-primary">
            <FileDown size={12} aria-hidden="true" /> Download standard template
          </a>
        </div>
      )}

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


      {job && (job.status === 'queued' || job.status === 'processing' || job.status === 'failed') && (
        <ReadingPanel job={job} carrierName={linerName(job.lin_id)}
          onRetry={() => apiRetryRateUpload(job.upload_id).then(watch).catch(e => onFlash((e as Error).message))}
          onDiscard={() => apiDiscardRateUpload(job.upload_id)
            .then(() => { onFlash('Upload discarded'); finishReview() })
            .catch(e => onFlash((e as Error).message))} />
      )}

      {format === 'carrier' && !busy && openUploads.length > 0 && (
        <div className="rounded-card border border-line-soft bg-surface p-4">
          <div className="mb-2 text-body font-semibold text-fg">Uploads in progress</div>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {openUploads.map(u => (
              <li key={u.upload_id} className="flex flex-wrap items-center gap-3 text-control">
                <span className="font-semibold text-fg">{u.filename}</span>
                <span className="text-fg-muted">
                  {linerName(u.lin_id)} · {u.status === 'review' && u.review_progress
                    ? `Review · ${u.review_progress.checked} of ${u.review_progress.total} checked`
                    : `${u.status}${u.stale ? ' (stopped)' : ''}`}
                </span>
                <Button size="sm" className="ml-auto" onClick={() => watch(u)}>{u.status === 'review' ? 'Review' : 'Open'}</Button>
              </li>
            ))}
          </ul>
        </div>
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
