import type { ReactNode } from "react"
import { Paperclip, ClipboardPaste, Globe } from "lucide-react"
import type { Booking } from "../../../../types"
import type { WorkspaceItem } from "../types"
import { Button, Field, Input, Textarea } from "../../../ui"
import { labelClass } from "../../../ui/controlStyles"
import { cn } from "../../../../lib/cn"
import { StepHeader, ReleaseOrderReference, FileAttach } from "../shared/components"
import { SELECTED_TOGGLE } from "../shared/styles"
import type { StepContext } from "./context"

export function renderSubmitSiStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    roRefCollapsed, setRoRefCollapsed, vgmCertFileName, setVgmCertFileName, setVgmCertContent, siContent,
    setSiContent, siFileName, setSiFileName, siMode, setSiMode, inttraSiLoading, formNote, setFormNote,
    handleModalSubmit,
  } = stepCtx
  const siBkg = actionModal.sourceData.booking as Booking
  const siCutoffCell = 'flex-1 border-r border-line-soft px-3 py-1.5 last:border-r-0'
  return (
    <div className="flex flex-col gap-4">
      <StepHeader title="RECORD SHIPPING INSTRUCTIONS" />

      {/* Booking summary */}
      <div className="rounded-card border border-line-soft bg-primary-subtle px-3.5 py-2.5 text-control text-fg">
        <strong>{siBkg.customer_name}</strong> - {siBkg.origin} → {siBkg.destination}
        <span className="ml-2 text-fg-muted">
          {siBkg.quantity}x {siBkg.container_type} · {siBkg.shipping_line || 'No liner'}
        </span>
      </div>

      {/* Cutoff dates */}
      {(siBkg.si_cutoff_date || siBkg.bl_cutoff_date || siBkg.vgm_cutoff_date) && (
        <div className="flex overflow-hidden rounded-card border border-line-soft bg-canvas text-label text-fg">
          {siBkg.si_cutoff_date && (
            <div className={siCutoffCell}><span className="text-fg-muted">SI Cutoff:</span> <strong>{siBkg.si_cutoff_date}</strong></div>
          )}
          {siBkg.bl_cutoff_date && (
            <div className={siCutoffCell}><span className="text-fg-muted">BL Cutoff:</span> <strong>{siBkg.bl_cutoff_date}</strong></div>
          )}
          {siBkg.vgm_cutoff_date && (
            <div className={siCutoffCell}><span className="text-fg-muted">VGM Cutoff:</span> <strong>{siBkg.vgm_cutoff_date}</strong></div>
          )}
        </div>
      )}

      {/* Collapsible Release Order reference */}
      {siBkg.release_order_fields && (
        <ReleaseOrderReference ro={siBkg.release_order_fields} bkg={siBkg} collapsed={roRefCollapsed} onToggle={() => setRoRefCollapsed(!roRefCollapsed)} />
      )}

      {/* SI Document: Paste / Upload */}
      <div className="flex flex-col gap-1">
        <span id="ws-ssi-doc-label" className={labelClass}>SI Document</span>
        <div role="group" aria-labelledby="ws-ssi-doc-label" className="mb-1 flex gap-2">
          <Button aria-pressed={siMode === 'paste'} className={cn(siMode === 'paste' && SELECTED_TOGGLE)}
            icon={<ClipboardPaste size={14} aria-hidden="true" />}
            onClick={() => setSiMode('paste')}>
            Paste
          </Button>
          <Button aria-pressed={siMode === 'upload'} className={cn(siMode === 'upload' && SELECTED_TOGGLE)}
            icon={<Paperclip size={14} aria-hidden="true" />}
            onClick={() => setSiMode('upload')}>
            Upload
          </Button>
        </div>
        {siMode === 'paste' && (
          <Textarea aria-labelledby="ws-ssi-doc-label" className="min-h-[90px] resize-y font-mono text-label leading-normal"
            value={siContent} onChange={e => setSiContent(e.target.value)}
            placeholder="Paste shipping instructions here..." />
        )}
        {siMode === 'upload' && (
          <FileAttach accept=".pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.txt,.doc,.docx" label="Choose file" fileName={siFileName}
            describedBy="ws-ssi-doc-label"
            onFile={file => {
              setSiFileName(file.name)
              const reader = new FileReader()
              reader.onload = () => setSiContent(reader.result as string)
              reader.readAsDataURL(file)
            }}
            onRemove={() => { setSiFileName(''); setSiContent('') }} />
        )}
      </div>

      {/* VGM Document */}
      <div className="flex flex-col gap-1">
        <span id="ws-ssi-vgm-label" className={labelClass}>VGM Document (optional)</span>
        <FileAttach accept=".pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.doc,.docx" label="Upload VGM" fileName={vgmCertFileName}
          describedBy="ws-ssi-vgm-label"
          onFile={f => {
            setVgmCertFileName(f.name)
            const r = new FileReader()
            r.onload = () => setVgmCertContent(r.result as string)
            r.readAsDataURL(f)
          }}
          onRemove={() => { setVgmCertFileName(''); setVgmCertContent('') }} />
      </div>

      <Field label="Notes">
        {ids => <Input {...ids} value={formNote} onChange={e => setFormNote(e.target.value)}
          placeholder="Any notes about the SI submission..." />}
      </Field>

      {/* Submit */}
      <div className="flex justify-end">
        <Button variant="primary" disabled={!siContent.trim() || inttraSiLoading}
          icon={<Globe size={14} aria-hidden="true" />} onClick={handleModalSubmit}>
          Record SI{vgmCertFileName ? ' (VGM attached)' : ''}
        </Button>
      </div>
    </div>
  )
}
