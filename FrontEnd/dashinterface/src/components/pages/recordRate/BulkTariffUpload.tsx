import { useEffect, useRef, useState } from 'react'
import { FileDown, FileSpreadsheet } from 'lucide-react'
import {
  apiCreateRateUpload, apiGetRateUpload, apiListOpenRateUploads, apiRetryRateUpload, apiUploadBulkTariffRates,
  type BulkTariffUploadResult, type RateUploadStatus,
} from '../../../api'
import type { LinerRecord, TradeLaneRecord } from '../../../types'
import { Button, Field, FileButton, Select, type Option } from '../../ui'
import { RateUploadReview } from './RateUploadReview'

type SheetFormat = 'standardized' | 'carrier'
const SHEET_FORMAT_OPTIONS: Option[] = [
  { value: 'standardized', label: 'Standardized template' },
  { value: 'carrier', label: 'Carrier file (AI reads it)' },
]
const POLL_MS = 3000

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
  const [result, setResult] = useState<BulkTariffUploadResult | null>(null)
  // Carrier files
  const [linerId, setLinerId] = useState('')
  const [job, setJob] = useState<RateUploadStatus | null>(null)
  const [openUploads, setOpenUploads] = useState<RateUploadStatus[]>([])
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const linerOptions: Option[] = linerList.map(l => ({ value: String(l.lin_id), label: l.name }))
  const linerName = (id: number) => linerList.find(l => l.lin_id === id)?.name ?? `Liner ${id}`

  const refreshOpen = () => apiListOpenRateUploads().then(setOpenUploads).catch(() => setOpenUploads([]))
  useEffect(() => { if (format === 'carrier') refreshOpen() }, [format])
  useEffect(() => () => { if (pollTimer.current) clearTimeout(pollTimer.current) }, [])

  // Poll a carrier upload until the AI has read it (review) or it failed
  const watch = (status: RateUploadStatus) => {
    setJob(status)
    if (pollTimer.current) clearTimeout(pollTimer.current)
    if (status.status === 'queued' || (status.status === 'processing' && !status.stale)) {
      onBusyChange(true)
      pollTimer.current = setTimeout(() => {
        apiGetRateUpload(status.upload_id).then(watch).catch(e => { onFlash(`Could not check the upload: ${(e as Error).message}`); onBusyChange(false) })
      }, POLL_MS)
    } else {
      onBusyChange(false)
    }
  }

  useEffect(() => {
    if (openUploadId) apiGetRateUpload(openUploadId).then(watch).catch(e => onFlash(`Could not open the upload: ${(e as Error).message}`))
  }, [openUploadId]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleFile = async (file: File) => {
    if (uploading) return
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      onFlash('Choose an Excel .xlsx file')
      return
    }
    if (format === 'carrier' && !linerId) {
      onFlash('Choose the carrier this file is from')
      return
    }
    setUploading(true)
    onBusyChange(true)
    setResult(null)
    try {
      if (format === 'standardized') {
        setResult(await apiUploadBulkTariffRates(file))
        onBusyChange(false)
      } else {
        watch(await apiCreateRateUpload(file, Number(linerId)))
      }
    } catch (e) {
      onFlash(`Tariff upload failed: ${(e as Error).message}`)
      onBusyChange(false)
    } finally {
      setUploading(false)
    }
  }

  const finishReview = () => {
    setJob(null)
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

  const busy = uploading || job?.status === 'queued' || job?.status === 'processing'
  return (
    <div className="mb-3">
      <div className="mb-4 grid max-w-[640px] grid-cols-2 gap-x-4">
        <Field label="Sheet format">
          {ids => (
            <Select {...ids} value={format} isDisabled={busy} options={SHEET_FORMAT_OPTIONS}
              onChange={v => { setFormat(v as SheetFormat); setResult(null); setJob(null) }} />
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
              ? 'Valid rows are saved on upload.'
              : 'Upload the file as the carrier sent it. The AI reads every sheet; you review what is flagged before anything is saved.'}
          </div>
        </div>
        <FileButton className="ml-auto" accept=".xlsx" isDisabled={busy} onSelect={files => { const f = files[0]; if (f) handleFile(f) }}>
          Choose File
        </FileButton>
        {uploading && <span className="text-control text-fg-muted">Uploading...</span>}
      </div>
      {format === 'standardized' && (
        <div className="-mt-3 mb-3 flex justify-end">
          <a href="/tariff_rates_template.xlsx" download="tariff_rates_template.xlsx" className="flex items-center gap-1 text-label font-semibold text-primary">
            <FileDown size={12} aria-hidden="true" /> Download standard template
          </a>
        </div>
      )}

      {result && (
        <div role="status" className="mb-4 text-control text-fg">
          <strong>{result.inserted_count} saved, {result.failed_count} failed</strong>
          {result.failed_rows?.length > 0 && (
            <ul className="mt-1 mb-0 pl-5">
              {result.failed_rows.map(({ row, errors }) => (
                <li key={row}>Row {row} - {errors.map(error => [error.loc?.join('.'), error.msg].filter(Boolean).join(': ')).join('; ')}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {job && (job.status === 'queued' || job.status === 'processing') && (
        <div role="status" className="mb-4 text-control text-fg">
          {job.stale
            ? <>Reading stopped (the server restarted). <Button size="sm" onClick={() => apiRetryRateUpload(job.upload_id).then(watch).catch(e => onFlash((e as Error).message))}>Retry</Button></>
            : <>Reading <strong>{job.filename}</strong>: {job.progress.stage ?? 'queued'}
                {job.progress.sheets_total ? ` (${job.progress.sheets_done ?? 0} of ${job.progress.sheets_total} sheets)` : ''}. This takes about 2 minutes.</>}
        </div>
      )}
      {job?.status === 'failed' && (
        <div role="status" className="mb-4 text-control text-fg">
          Reading <strong>{job.filename}</strong> failed: {job.error?.message ?? 'unknown error'}.{' '}
          <Button size="sm" onClick={() => apiRetryRateUpload(job.upload_id).then(watch).catch(e => onFlash((e as Error).message))}>Retry</Button>
        </div>
      )}

      {format === 'carrier' && !busy && openUploads.length > 0 && (
        <div className="rounded-card border border-line-soft bg-surface p-4">
          <div className="mb-2 text-body font-semibold text-fg">Uploads in progress</div>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {openUploads.map(u => (
              <li key={u.upload_id} className="flex flex-wrap items-center gap-3 text-control">
                <span className="font-semibold text-fg">{u.filename}</span>
                <span className="text-fg-muted">{linerName(u.lin_id)} - {u.status}{u.stale ? ' (stopped)' : ''}</span>
                <Button size="sm" className="ml-auto" onClick={() => watch(u)}>{u.status === 'review' ? 'Review' : 'Open'}</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
