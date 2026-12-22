import { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { apiCreateAdhocRate, apiDeleteAdhocRate, apiPatchAdhocRate, apiCheckAdhocRates } from '../../../api'
import type { AdhocRateFields, AdhocRateCheckRow } from '../../../api'
import type { OceanSchedule } from '../../../types'
import { Button, Modal, Tooltip } from '../../ui'
import { formatMoney } from '../../../lib/money'
import AdhocRateModal from './AdhocRateModal'

export const scheduleName = (s: OceanSchedule) =>
  `${s.carrierName || s.scac || '-'} ${s.vesselName || '-'}${s.voyageNumber ? ` / ${s.voyageNumber}` : ''}`

export function useAdhocRates(schedules: Map<number, OceanSchedule>, onFlash: (msg: string) => void) {
  // Row whose adhoc rate dialog is open
  const [modalIdx, setModalIdx] = useState<number | null>(null)
  const [adhocSaving, setAdhocSaving] = useState(false)
  const adhocSavingRef = useRef(false)
  // Rows with saved adhoc rates: row key -> Map<container_type, adhoc_id>
  const [savedAdhocIds, setSavedAdhocIds] = useState<Map<number, Map<string, number>>>(new Map())
  // Rows with saved adhoc rate data: row key -> AdhocRateFields[]
  const [savedAdhocData, setSavedAdhocData] = useState<Map<number, AdhocRateFields[]>>(new Map())
  const [adhocDeleting, setAdhocDeleting] = useState(false)
  // Existing-rates check: shown before opening the input modal for a new entry
  const [checkingIdx, setCheckingIdx] = useState<number | null>(null)
  const [existingRates, setExistingRates] = useState<AdhocRateCheckRow[] | null>(null)
  const [confirmIdx, setConfirmIdx] = useState<number | null>(null)
  // Row whose Delete button is showing the "Delete?" confirmation
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState<number | null>(null)
  // Button to focus after the next render: a swapped or removed button leaves focus on the page body
  const tbodyRef = useRef<HTMLTableSectionElement>(null)
  const pendingFocus = useRef<{ idx: number; action: 'input' | 'delete' | 'cancel' } | null>(null)
  useEffect(() => {
    const target = pendingFocus.current
    if (!target) return
    pendingFocus.current = null
    tbodyRef.current?.querySelector<HTMLElement>(`tr[data-row="${target.idx}"] [data-action="${target.action}"]`)?.focus()
  })


  const [previous, setPrevious] = useState(schedules)
  if (previous !== schedules) {
    setPrevious(schedules)
    setModalIdx(null)
    setConfirmIdx(null)
    setExistingRates(null)
    setConfirmDeleteIdx(null)
    setSavedAdhocIds(new Map())
    setSavedAdhocData(new Map())
  }

  const hasAdhocRates = (idx: number) => {
    const ids = savedAdhocIds.get(idx)
    return ids != null && ids.size > 0
  }

  /** Check for existing adhoc rates before opening the input modal. */
  const handleInputRate = async (idx: number) => {
    // If the row already has locally saved rates, go straight to edit
    if (hasAdhocRates(idx)) {
      setModalIdx(idx)
      return
    }
    // Send the schedule details to the backend to check for existing rates
    setCheckingIdx(idx)
    try {
      const rows = await apiCheckAdhocRates(schedules.get(idx)!)
      if (rows.length > 0) {
        setExistingRates(rows)
        setConfirmIdx(idx)
      } else {
        setModalIdx(idx)
      }
    } catch {
      // If the check fails, let the user proceed anyway
      setModalIdx(idx)
    } finally {
      setCheckingIdx(null)
    }
  }

  const handleSaveAdhocRates = async (rateDataArray: AdhocRateFields[]) => {
    if (modalIdx === null || adhocSavingRef.current) return
    // Validate dates
    for (const rd of rateDataArray) {
      if (rd.valid_to < rd.valid_from) { onFlash('Valid To must be on or after Valid From'); return }
    }
    adhocSavingRef.current = true
    setAdhocSaving(true)
    const idx = modalIdx
    try {
      const existingIds = savedAdhocIds.get(idx) ?? new Map<string, number>()
      const newIds = new Map<string, number>()
      const newContainerTypes = new Set(rateDataArray.map(r => r.container_type!))

      // Create or patch each rate
      for (const rateData of rateDataArray) {
        const ct = rateData.container_type!
        const existingAdhocId = existingIds.get(ct)
        if (existingAdhocId) {
          // Patch existing rate
          await apiPatchAdhocRate(existingAdhocId, rateData)
          newIds.set(ct, existingAdhocId)
        } else {
          // Create new rate (backend creates/reuses schedule atomically)
          const res = await apiCreateAdhocRate(schedules.get(idx)!, rateData)
          newIds.set(ct, res.adhoc_id)
        }
      }

      // Delete rates for container types that were removed
      for (const [ct, adhocId] of existingIds) {
        if (!newContainerTypes.has(ct)) {
          await apiDeleteAdhocRate(adhocId)
        }
      }

      setSavedAdhocIds(prev => new Map(prev).set(idx, newIds))
      setSavedAdhocData(prev => new Map(prev).set(idx, rateDataArray))
      onFlash(existingIds.size > 0 ? 'Adhoc rates updated' : 'Adhoc rates saved')
      setModalIdx(null)
    } catch {
      onFlash('Failed to save adhoc rates')
    } finally {
      adhocSavingRef.current = false
      setAdhocSaving(false)
    }
  }

  const handleDeleteAdhocRates = async (idx: number) => {
    const ids = savedAdhocIds.get(idx)
    if (!ids || ids.size === 0) return
    setAdhocDeleting(true)
    try {
      // Delete all adhoc rates for the row
      for (const adhocId of ids.values()) {
        await apiDeleteAdhocRate(adhocId)
      }
      setSavedAdhocIds(prev => { const n = new Map(prev); n.delete(idx); return n })
      setSavedAdhocData(prev => { const n = new Map(prev); n.delete(idx); return n })
      pendingFocus.current = { idx, action: 'input' }
      onFlash('Adhoc rates deleted')
    } catch {
      pendingFocus.current = { idx, action: 'delete' }
      onFlash('Failed to delete adhoc rates')
    } finally {
      setAdhocDeleting(false)
    }
  }

  const modalRow = modalIdx !== null ? schedules.get(modalIdx) : undefined

  const renderActions = (i: number) => {
    const s = schedules.get(i)!
    return (
      <div className="flex justify-center gap-1">
        <Button
          size="sm"
          data-action="input"
          isPending={checkingIdx === i}
          aria-label={`${hasAdhocRates(i) ? 'Edit Rates' : 'Input Rate'} for ${scheduleName(s)}`}
          onClick={() => handleInputRate(i)}
        >
          {hasAdhocRates(i) ? 'Edit Rates' : 'Input Rate'}
        </Button>
        {hasAdhocRates(i) && (confirmDeleteIdx === i ? (
          <div
            className="flex items-center gap-1"
            onKeyDown={e => {
              if (e.key !== 'Escape') return
              e.stopPropagation()
              pendingFocus.current = { idx: i, action: 'delete' }
              setConfirmDeleteIdx(null)
            }}
          >
            <span className="text-label whitespace-nowrap text-danger">Delete?</span>
            <Tooltip content="Confirm delete">
              <Button
                size="sm"
                className="w-7 px-0 text-danger"
                icon={<Check size={14} aria-hidden="true" />}
                aria-label="Confirm delete"
                onClick={() => { setConfirmDeleteIdx(null); handleDeleteAdhocRates(i) }}
              />
            </Tooltip>
            <Tooltip content="Cancel">
              <Button
                size="sm"
                className="w-7 px-0"
                data-action="cancel"
                icon={<X size={14} aria-hidden="true" />}
                aria-label="Cancel"
                onClick={() => { pendingFocus.current = { idx: i, action: 'delete' }; setConfirmDeleteIdx(null) }}
              />
            </Tooltip>
          </div>
        ) : (
          <Button
            size="sm"
            variant="danger"
            data-action="delete"
            aria-label={`Delete rates for ${scheduleName(s)}`}
            disabled={adhocDeleting}
            onClick={() => { pendingFocus.current = { idx: i, action: 'cancel' }; setConfirmDeleteIdx(i) }}
          >
            Delete
          </Button>
        ))}
      </div>
    )
  }

  const dialogs = (
    <>
      {modalRow && modalIdx !== null && (
        <AdhocRateModal
          key={modalIdx}
          schedule={modalRow}
          initial={savedAdhocData.get(modalIdx)}
          saving={adhocSaving}
          onClose={() => setModalIdx(null)}
          onSave={handleSaveAdhocRates}
        />
      )}

      {/* Existing rates confirmation dialog */}
      {confirmIdx !== null && existingRates && existingRates.length > 0 && (
        <Modal
          isOpen
          onClose={() => { setConfirmIdx(null); setExistingRates(null) }}
          title="Existing Adhoc Rates"
          size="lg"
          footer={
            <>
              <Button onClick={() => { setConfirmIdx(null); setExistingRates(null) }}>Cancel</Button>
              <Button
                variant="primary"
                onClick={() => { const idx = confirmIdx; setConfirmIdx(null); setExistingRates(null); setModalIdx(idx) }}
              >
                Proceed Anyway
              </Button>
            </>
          }
        >
          <p className="m-0 text-label text-fg-muted">
            This schedule already has <strong>{existingRates.length}</strong> adhoc rate{existingRates.length !== 1 ? 's' : ''}.
            Do you still want to add another?
          </p>
          <div className="mt-2 overflow-hidden rounded-card border border-line">
            <table className="w-full border-collapse text-label">
              <thead>
                <tr className="bg-canvas">
                  <th className="px-2 py-1.5 text-left font-bold">Container</th>
                  <th className="px-2 py-1.5 text-right font-bold">Rate</th>
                  <th className="px-2 py-1.5 text-left font-bold">Valid From</th>
                  <th className="px-2 py-1.5 text-left font-bold">Valid To</th>
                  <th className="px-2 py-1.5 text-right font-bold">TEUs</th>
                  <th className="px-2 py-1.5 text-left font-bold">Remark</th>
                </tr>
              </thead>
              <tbody>
                {existingRates.map(r => (
                  <tr key={r.adhoc_id} className="border-t border-line-soft">
                    <td className="px-2 py-1.5">{r.container_type ?? '-'}</td>
                    <td className="px-2 py-1.5 text-right font-semibold">{formatMoney(parseFloat(r.rate), 'USD')}</td>
                    <td className="px-2 py-1.5">{r.valid_from}</td>
                    <td className="px-2 py-1.5">{r.valid_to}</td>
                    <td className="px-2 py-1.5 text-right">{r.teus ?? '-'}</td>
                    <td className="px-2 py-1.5 text-fg-muted">{r.remark ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Modal>
      )}
    </>
  )

  return { tbodyRef, savedAdhocData, renderActions, dialogs }
}
