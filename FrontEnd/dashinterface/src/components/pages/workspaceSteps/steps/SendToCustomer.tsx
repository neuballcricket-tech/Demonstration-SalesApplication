import type { ReactNode } from "react"
import { FileText, Mail, MessageCircle, ChevronDown } from "lucide-react"
import type { Inquiry } from "../../../../types"
import { apiGetQuotationFile } from "../../../../api"
import type { WorkspaceItem } from "../types"
import { htmlToText, openMailto } from "../utils"
import { lookupQuotationId } from "../actions/shared"
import { Button, Checkbox, Field, Input } from "../../../ui"
import { labelClass } from "../../../ui/controlStyles"
import { cn } from "../../../../lib/cn"
import { ContextCard } from "../shared/components"
import { SELECTED_TOGGLE, SELECTED_SUCCESS } from "../shared/styles"
import type { StepContext } from "./context"
import { QuoteApprovalGate } from "./QuoteApprovalGate"

export function renderSendToCustomerStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    quotationContent, sendMethod, setSendMethod, waConfirmed, setWaConfirmed, emailConfirmed, setEmailConfirmed,
    draftCollapsed, setDraftCollapsed, customerContactEmail, setCustomerContactEmail, customerContactPhone,
    setCustomerContactPhone, formNote, setFormNote, unsentQuotations, lastQuotationId, handleModalSubmit, onFlash,
    pdfDownloading, setPdfDownloading, pdfDownloaded, setPdfDownloaded,
  } = stepCtx
  const ctx = actionModal.previousContext
  const quotationFromLog = ctx?.notes?.match(/Quotation:\n([\s\S]+)/)?.[1] ?? ''
  const stcInquiry = actionModal.sourceData.inquiry as Inquiry
  // Fallback: extract plain text from backend body_html if no local quotation content
  const unsentQuote = unsentQuotations.find(q => q.inq_id === stcInquiry.inq_id)
  let quotationText = quotationContent || quotationFromLog
  if (!quotationText && unsentQuote?.body_html) {
    quotationText = htmlToText(unsentQuote.body_html)
  }
  const emailSubject = `Quotation for ${stcInquiry.customer_name} - ${stcInquiry.id}`

  // Resolve quote_id for fetching the saved PDF from S3
  const resolvedQuoteId = lastQuotationId ?? lookupQuotationId(stcInquiry.inq_id) ?? unsentQuote?.quote_id ?? (stcInquiry as Inquiry & { quotation_id?: number }).quotation_id ?? null

  const handleOpenOutlook = () => {
    openMailto(customerContactEmail, emailSubject, quotationText)
  }
  const handleDownloadPdf = () => {
    if (!resolvedQuoteId) return
    setPdfDownloading(true)
    apiGetQuotationFile(resolvedQuoteId)
      .then(res => {
        // The backend returns a null link when signing the file URL fails
        if (!res.download_url) {
          onFlash('Could not get a download link for the quotation file. Please try again.')
          return
        }
        window.open(res.download_url, '_blank')
        setPdfDownloaded(true)
      })
      .catch(err => {
        console.error('[Workspace] Failed to fetch quotation file:', err)
        onFlash('Could not download the quotation file. It may not have been saved yet.')
      })
      .finally(() => setPdfDownloading(false))
  }

  const stcDisabled =
    (sendMethod === 'email' && (!customerContactEmail.trim() || !customerContactEmail.includes('@') || !emailConfirmed)) ||
    (sendMethod === 'whatsapp' && !waConfirmed)

  // A quote below the margin limits waits for its approval: nothing goes to the customer until then (RBAC Phase 6)
  return (
    <QuoteApprovalGate quoteId={resolvedQuoteId} onFlash={onFlash}>
    {canSend => (
    <div className="flex flex-col gap-3">
      {ctx && <ContextCard ctx={ctx} />}

      {/* Quotation preview - collapsible, plain text only */}
      {quotationText && (
        <div className="overflow-hidden rounded-card border border-line-soft">
          <button type="button" aria-expanded={!draftCollapsed} onClick={() => setDraftCollapsed(c => !c)}
            className="flex w-full items-center justify-between border-none bg-canvas px-3 py-2 text-label hover:bg-surface-hover">
            <span className="flex items-center gap-1.5 font-bold tracking-label text-primary uppercase">
              <FileText size={12} aria-hidden="true" /> Quotation Preview
            </span>
            <ChevronDown size={14} aria-hidden="true" className={cn('text-fg-muted transition-transform', draftCollapsed && '-rotate-90')} />
          </button>
          {!draftCollapsed && (
            <div className="max-h-60 overflow-y-auto border-t border-line-soft bg-canvas px-3 py-2.5 text-label leading-normal whitespace-pre-wrap text-fg-label">
              {quotationText}
            </div>
          )}
        </div>
      )}

      {/* Send method toggle */}
      <div className="flex flex-col gap-1">
        <span id="ws-stc-method-label" className={labelClass}>Send Method</span>
        <div role="group" aria-labelledby="ws-stc-method-label" className="flex gap-2">
          <Button aria-pressed={sendMethod === 'email'} className={cn(sendMethod === 'email' && SELECTED_TOGGLE)}
            icon={<Mail size={14} aria-hidden="true" />}
            onClick={() => { setSendMethod('email'); setEmailConfirmed(false) }}>
            Email
          </Button>
          <Button aria-pressed={sendMethod === 'whatsapp'} className={cn(sendMethod === 'whatsapp' && SELECTED_TOGGLE)}
            icon={<MessageCircle size={14} aria-hidden="true" />}
            onClick={() => { setSendMethod('whatsapp'); setEmailConfirmed(false) }}>
            WhatsApp
          </Button>
        </div>
      </div>

      {/* Email fields */}
      {sendMethod === 'email' && (
        <>
          <Field label="Customer Email" required>
            {ids => <Input {...ids} type="email"
              value={customerContactEmail} onChange={e => setCustomerContactEmail(e.target.value)}
              placeholder="customer@example.com" autoFocus />}
          </Field>
          {customerContactEmail.includes('@') && (
            <>
              {/* Download quotation PDF from S3 */}
              {resolvedQuoteId && (
                <Button className={cn('w-full justify-start', pdfDownloaded && SELECTED_SUCCESS)}
                  icon={<FileText size={14} aria-hidden="true" />}
                  isPending={pdfDownloading} disabled={!canSend} onClick={handleDownloadPdf}>
                  {pdfDownloading ? 'Downloading...' : pdfDownloaded ? 'Downloaded - attach to email' : 'Download Quotation PDF'}
                </Button>
              )}
              {/* Open Outlook compose with quotation text in body */}
              <Button variant="primary" className="w-full justify-start" icon={<Mail size={14} aria-hidden="true" />} disabled={!canSend} onClick={handleOpenOutlook}>
                Open in Outlook
              </Button>
              <p className="m-0 px-0.5 text-label leading-snug text-fg-muted">
                {resolvedQuoteId
                  ? 'Download the PDF first, then open Outlook and attach it to the email before sending.'
                  : 'Opens Outlook with the quotation text. Attach any files manually if needed.'}
              </p>
              <div className="rounded-card border border-info-line bg-info-bg px-3.5 py-2.5">
                <Checkbox checked={emailConfirmed} onChange={setEmailConfirmed} className="items-start">
                  <span className="leading-4 text-fg-label">
                    I confirm that I have sent this quotation to the customer via email.
                    <span className="mt-0.5 block text-label text-fg-muted">
                      Download the PDF, open Outlook, attach the file, verify the content, send it, then check this box.
                    </span>
                  </span>
                </Checkbox>
              </div>
            </>
          )}
        </>
      )}

      {/* WhatsApp fields */}
      {sendMethod === 'whatsapp' && (
        <>
          <Field label="Customer WhatsApp Number" required>
            {ids => <Input {...ids}
              value={customerContactPhone} onChange={e => setCustomerContactPhone(e.target.value)}
              placeholder="+94 7X XXX XXXX" autoFocus />}
          </Field>
          {customerContactPhone.replace(/\s/g, '').length >= 8 && (
            <>
              {/* Download quotation PDF for WhatsApp attachment */}
              {resolvedQuoteId && (
                <Button className={cn('w-full justify-start', pdfDownloaded && SELECTED_SUCCESS)}
                  icon={<FileText size={14} aria-hidden="true" />}
                  isPending={pdfDownloading} disabled={!canSend} onClick={handleDownloadPdf}>
                  {pdfDownloading ? 'Downloading...' : pdfDownloaded ? 'Downloaded - attach to WhatsApp' : 'Download Quotation PDF'}
                </Button>
              )}
              {/* Open WhatsApp with pre-filled message */}
              <Button variant="primary" className="w-full justify-start" icon={<MessageCircle size={14} aria-hidden="true" />}
                disabled={!canSend} onClick={() => {
                  const phone = customerContactPhone.replace(/[\s\-()]/g, '').replace(/^\+/, '')
                  const waUrl = `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(quotationText)}`
                  window.open(waUrl, '_blank')
                }}>
                Open in WhatsApp
              </Button>
              <p className="m-0 px-0.5 text-label leading-snug text-fg-muted">
                {resolvedQuoteId
                  ? 'Download the PDF first, then open WhatsApp and attach it to the chat before sending.'
                  : 'Opens WhatsApp Web with the quotation text pre-filled.'}
              </p>
              <div className="rounded-card border border-success-line bg-success-bg px-3.5 py-2.5">
                <Checkbox checked={waConfirmed} onChange={setWaConfirmed} className="items-start">
                  <span className="leading-4 text-fg-label">
                    I confirm that I have sent this quotation to the customer via WhatsApp.
                    <span className="mt-0.5 block text-label text-fg-muted">
                      Download the PDF, open WhatsApp, attach the file, verify the content, send it, then check this box.
                    </span>
                  </span>
                </Checkbox>
              </div>
            </>
          )}
        </>
      )}

      <Field label="Notes (optional)">
        {ids => <Input {...ids} value={formNote}
          onChange={e => setFormNote(e.target.value)}
          placeholder="Any additional notes..." />}
      </Field>

      {/* Submit */}
      <div className="flex justify-end gap-2.5 border-t border-line-soft pt-4">
        <Button variant="primary" disabled={stcDisabled || !canSend}
          icon={sendMethod === 'email' ? <Mail size={14} aria-hidden="true" /> : <MessageCircle size={14} aria-hidden="true" />}
          onClick={handleModalSubmit}>
          {sendMethod === 'email' ? 'Send via Email' : 'Confirm WhatsApp Sent'}
        </Button>
      </div>
    </div>
    )}
    </QuoteApprovalGate>
  )
}
