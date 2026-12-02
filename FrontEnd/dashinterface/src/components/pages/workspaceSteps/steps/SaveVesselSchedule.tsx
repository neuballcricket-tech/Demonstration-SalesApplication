import type { ReactNode } from "react"
import { X } from "lucide-react"
import type { UserRole, Booking } from "../../../../types"
import type { WorkspaceItem } from "../types"
import { Button, ComboBox, DatePicker, Field, Input, Select, Textarea, Tooltip, type ComboBoxItem } from "../../../ui"
import { StepHeader, ToggleGroup } from "../shared/components"
import type { StepContext } from "./context"

export function renderSaveVesselScheduleStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    vesselScheduleType, setVesselScheduleType, formVessel, setFormVessel, formVoyage, setFormVoyage, vesselPol,
    setVesselPol, vesselEtaPol, setVesselEtaPol, vesselEtdPol, setVesselEtdPol, vesselRoutingType,
    setVesselRoutingType, vesselFinalPod, setVesselFinalPod, vesselEtaFpod, setVesselEtaFpod, vesselRemarks,
    setVesselRemarks, vesselAgent, setVesselAgent, selectedReleaseOrderId, setSelectedReleaseOrderId,
    showVesselSuggestions, setShowVesselSuggestions, bookings, vesselSchedules, activeEmployee, activeRole,
    onAddVesselSchedule, onMarkBlVesselConfirmed, onLogActivity, onFlash, setActionModal, setVesselCreatedPrompt,
  } = stepCtx
  const blBkg = actionModal.sourceData.booking as Booking
  const roBookings = bookings.filter(b => b.release_order_fields)
  const applyReleaseOrder = (roId: string) => {
    setSelectedReleaseOrderId(roId)
    const ro = bookings.find(b => b.id === roId)
    if (!ro) return
    setFormVessel(ro.vessel_name || '')
    setFormVoyage(ro.voyage_number || '')
    setVesselPol(ro.origin || '')
    setVesselFinalPod(ro.destination || '')
    if (ro.release_order_fields) {
      setVesselEtdPol(ro.release_order_fields.etd || '')
      setVesselEtaFpod(ro.release_order_fields.eta || '')
    }
  }
  const twoWeeksAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()
  const vesselMatches = formVessel.trim().length >= 2
    ? vesselSchedules
        .filter(vs => vs.created_at >= twoWeeksAgo && vs.vessel_name.toLowerCase().includes(formVessel.trim().toLowerCase()))
        .reduce<typeof vesselSchedules>((acc, vs) => {
          const key = `${vs.vessel_name.toLowerCase()}|${vs.voyage_number.toLowerCase()}`
          const existing = acc.findIndex(v => `${v.vessel_name.toLowerCase()}|${v.voyage_number.toLowerCase()}` === key)
          if (existing >= 0) { if (vs.created_at > acc[existing].created_at) acc[existing] = vs }
          else acc.push(vs)
          return acc
        }, [])
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 5)
    : []
  const applyVesselSchedule = (vs: typeof vesselSchedules[number]) => {
    setFormVessel(vs.vessel_name); setFormVoyage(vs.voyage_number)
    setVesselScheduleType(vs.schedule_type); setVesselPol(vs.pol)
    setVesselEtaPol(vs.eta_pol); setVesselEtdPol(vs.etd_pol)
    setVesselRoutingType(vs.routing_type); setVesselFinalPod(vs.final_pod)
    setVesselEtaFpod(vs.eta_fpod); setVesselRemarks(vs.remarks)
    setVesselAgent(vs.agent); setShowVesselSuggestions(false)
  }
  // Picking a suggestion fills the whole schedule; items are keyed by schedule id because one vessel can have several voyages.
  // The pick replaces the text with the vessel name, which would reopen the list, so right after a pick (fields match a
  // suggestion and showVesselSuggestions is false) the list is empty. Typing or leaving the field shows it again.
  const vesselJustPicked = !showVesselSuggestions && vesselMatches.some(vs => vs.vessel_name === formVessel && vs.voyage_number === formVoyage)
  const vesselItems: ComboBoxItem[] = (vesselJustPicked ? [] : vesselMatches).map(vs => ({
    value: vs.id,
    label: `${vs.vessel_name} / ${vs.voyage_number}`,
    description: `${vs.pol}${vs.final_pod ? ` → ${vs.final_pod}` : ''}${vs.etd_pol ? ` · ETD ${vs.etd_pol}` : ''} · ${vs.schedule_type}`,
  }))
  const svsDate = (label: string, value: string, onChange: (v: string) => void) => (
    <Field label={label}>
      {ids => (
        <div className="flex gap-1">
          <DatePicker {...ids} className="flex-1" value={value} onChange={onChange} />
          {value && (
            <Tooltip content={`Clear ${label}`}>
              <Button variant="ghost" className="w-8 px-0" aria-label={`Clear ${label}`}
                icon={<X size={14} aria-hidden="true" />} onClick={() => onChange('')} />
            </Tooltip>
          )}
        </div>
      )}
    </Field>
  )
  return (
    <div className="flex flex-col gap-4">
      <StepHeader title="VESSEL SCHEDULE" subtitle={`${blBkg.customer_name} · ${blBkg.origin} → ${blBkg.destination}`} />

      {roBookings.length > 0 && (
        <Field label="Pre-fill from Release Order (optional)">
          {ids => <Select {...ids} value={selectedReleaseOrderId} onChange={applyReleaseOrder}
            options={[
              { value: '', label: '- Select a release order -' },
              ...roBookings.map(b => ({ value: b.id, label: `${b.customer_name} · ${b.vessel_name} / ${b.voyage_number} (${b.origin} → ${b.destination})` })),
            ]} />}
        </Field>
      )}

      <ToggleGroup label="Vessel Schedule Type" options={['FCL', 'CONSOL', 'BOTH'] as const} value={vesselScheduleType}
        onSelect={setVesselScheduleType} stretch />

      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Field label="Vessel" hint="Recent vessels from the last 2 weeks">
          {ids => <ComboBox {...ids} value={formVessel} onChange={v => { setFormVessel(v); setShowVesselSuggestions(true) }} items={vesselItems}
            filter={() => true} menuTrigger="focus" onBlur={() => setShowVesselSuggestions(true)}
            onPick={id => { const vs = vesselMatches.find(v => v.id === id); if (vs) applyVesselSchedule(vs) }}
            placeholder="e.g. MSC America" />}
        </Field>
        <Field label="Voyage">
          {ids => <Input {...ids} value={formVoyage} onChange={e => setFormVoyage(e.target.value)} placeholder="e.g. QB614W" />}
        </Field>
        <Field label="Port of Loading">
          {ids => <Input {...ids} value={vesselPol} onChange={e => setVesselPol(e.target.value)} placeholder="e.g. Colombo" />}
        </Field>
        {svsDate('ETD POL', vesselEtdPol, setVesselEtdPol)}
        {svsDate('ETA POL', vesselEtaPol, setVesselEtaPol)}
        <Field label="Routing Type">
          {ids => <Select {...ids} value={vesselRoutingType} onChange={v => setVesselRoutingType(v as 'DIRECT' | 'TRANSSHIPMENT')}
            options={[{ value: 'DIRECT', label: 'Direct' }, { value: 'TRANSSHIPMENT', label: 'Transshipment' }]} />}
        </Field>
        <Field label="Final Port of Discharge">
          {ids => <Input {...ids} value={vesselFinalPod} onChange={e => setVesselFinalPod(e.target.value)} placeholder="e.g. Felixstowe" />}
        </Field>
        {svsDate('ETA FPOD', vesselEtaFpod, setVesselEtaFpod)}
      </div>

      <Field label="Remarks">
        {ids => <Textarea {...ids} rows={2} className="resize-y" value={vesselRemarks} onChange={e => setVesselRemarks(e.target.value)} placeholder="Any remarks about the vessel schedule..." />}
      </Field>
      <Field label="Agent">
        {ids => <Textarea {...ids} rows={2} className="resize-y" value={vesselAgent} onChange={e => setVesselAgent(e.target.value)} placeholder="Agent details..." />}
      </Field>

      <div className="flex justify-end">
        <Button variant="primary"
          disabled={!formVessel.trim() || !formVoyage.trim()}
          onClick={() => {
            onAddVesselSchedule({
              vessel_name: formVessel.trim(), voyage_number: formVoyage.trim(),
              schedule_type: vesselScheduleType, pol: vesselPol.trim(),
              eta_pol: vesselEtaPol, etd_pol: vesselEtdPol,
              routing_type: vesselRoutingType, final_pod: vesselFinalPod.trim(),
              eta_fpod: vesselEtaFpod, remarks: vesselRemarks.trim(),
              agent: vesselAgent.trim(), created_at: new Date().toISOString(),
              created_by: activeEmployee.id,
            })
            onMarkBlVesselConfirmed(blBkg.id)
            onLogActivity({
              actor_role: activeRole as UserRole, actor_id: activeEmployee.id,
              action: `Vessel schedule confirmed for ${blBkg.customer_name}: ${formVessel.trim()} / ${formVoyage.trim()}${vesselEtdPol ? ` · ETD ${vesselEtdPol}` : ''}`,
              ref_type: 'booking', ref_id: blBkg.id, customer_name: blBkg.customer_name, pushed_to: 'CS', notes: '',
            })
            onFlash(`Vessel schedule saved for ${blBkg.customer_name}`)
            setVesselCreatedPrompt({
              vesselName: formVessel.trim(), voyageNumber: formVoyage.trim(),
              pol: vesselPol.trim(), fpod: vesselFinalPod.trim(),
              etdPol: vesselEtdPol, etaFpod: vesselEtaFpod,
              bookingId: blBkg.id,
            })
            setActionModal(null)
          }}>
          Confirm Vessel Schedule →
        </Button>
      </div>
    </div>
  )
}
