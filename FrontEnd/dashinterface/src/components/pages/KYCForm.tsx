import { useMemo, useState } from 'react'
import { FileCheck, Printer, Send, Loader2, ShieldCheck } from 'lucide-react'
import type { Customer } from '../../types'
import { useRole } from '../../RoleContext'
import { apiSendKyc } from '../../api'
import { Button, ComboBox, Field, Input, uniqueItems } from '../ui'
import { cn } from '../../lib/cn'

// Screen-only controls: hidden when printing
const CARD = 'rounded-card border border-line-soft bg-surface p-4'

// Printable form
const SECTION = 'border-0 border-b border-line-soft px-8 py-6 print:py-4'
const SECTION_TITLE = 'm-0 mb-4 border-0 border-b border-line-soft pb-2.5 text-control font-bold tracking-label text-primary uppercase print:mb-3 print:break-after-avoid'
const FIELD_GRID = 'grid grid-cols-2 gap-x-5 gap-y-4 print:gap-y-3 print:*:break-inside-avoid'
const LABEL = 'mb-2 block text-label font-semibold tracking-label text-fg-label uppercase'
const LINE = 'h-8 rounded-control border border-line bg-surface print:bg-transparent'
const INSTRUCTIONS = 'border-0 border-b border-line-soft bg-warning-bg px-8 py-3.5 text-control leading-relaxed text-fg-label print:break-inside-avoid print:break-after-avoid print:py-2'
const OPTION_BOX = 'size-4 shrink-0 rounded-control border border-fg-muted'
const OPTION_ITEM = 'flex items-center rounded-card border border-line-soft bg-canvas text-control text-fg-label print:break-inside-avoid print:bg-transparent'
const REF_GRID = 'grid grid-cols-[36px_1fr_1fr_1fr] gap-3 px-3.5 py-2.5'
const SIG_LABEL = 'text-label font-semibold tracking-label text-fg-muted uppercase'

interface KYCFormProps {
  customers: Customer[]
  onFlash: (msg: string) => void
}

export default function KYCForm({ customers, onFlash }: KYCFormProps) {
  const { hasPermission } = useRole()
  const canSendKyc = hasPermission('kyc:send')
  const canVerifyKyc = hasPermission('kyc:verify')
  const today = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

  const [customerName, setCustomerName] = useState('')
  const [recipientEmail, setRecipientEmail] = useState('')
  const [sending, setSending] = useState(false)

  const customerItems = useMemo(() => uniqueItems(customers.map(c => ({ value: c.name }))), [customers])

  const canSend = customerName.trim() && recipientEmail.trim() && recipientEmail.includes('@')

  const handleSendKyc = async () => {
    if (!canSend || sending) return
    setSending(true)
    try {
      const res = await apiSendKyc({
        customer_name: customerName.trim(),
        recipient_email: recipientEmail.trim(),
      })
      if (res.success) {
        onFlash(`KYC form sent to ${recipientEmail}`)
        setCustomerName('')
        setRecipientEmail('')
      } else {
        onFlash(`Failed to send KYC: ${res.message}`)
      }
    } catch {
      onFlash('Failed to send KYC - check backend connection')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="mx-auto max-w-[1200px] p-6 print:p-0">
      {/* Screen-only header with print button */}
      <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-2">
          <FileCheck size={18} aria-hidden="true" className="text-primary" />
          <h2 className="m-0 text-title font-bold text-fg">KYC Form</h2>
          <span className="ml-2 text-label text-fg-muted">
            Generate a printable Know Your Customer form or email it directly
          </span>
        </div>
        <Button variant="primary" icon={<Printer size={14} aria-hidden="true" />} onClick={() => window.print()}>
          Print / Save as PDF
        </Button>
      </div>

      {/* Send KYC via Email card (screen-only) */}
      <div className={cn(CARD, 'mb-4 print:hidden')}>
        <h3 className="m-0 mb-1 text-label font-bold tracking-label text-fg-label uppercase">Send KYC Form via Email</h3>
        <div className="mb-3.5 text-label text-fg-muted">Email the KYC form directly to a customer using Resend</div>
        <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-x-4">
          <Field label="Customer Name">
            {ids => (
              <ComboBox
                {...ids}
                value={customerName}
                onChange={setCustomerName}
                items={customerItems}
                placeholder="Select or type customer name..."
              />
            )}
          </Field>
          <Field label="Recipient Email">
            {ids => (
              <Input
                {...ids}
                type="email"
                value={recipientEmail}
                onChange={e => setRecipientEmail(e.target.value)}
                placeholder="customer@example.com"
              />
            )}
          </Field>
          <div className="flex gap-2">
            {/* Not disabled while sending: disabling the focused button would drop focus to the page.
                handleSendKyc ignores repeat presses while a send is in flight. */}
            <Button
              variant="primary"
              aria-busy={sending || undefined}
              icon={sending ? <Loader2 size={14} aria-hidden="true" className="animate-spin" /> : <Send size={14} aria-hidden="true" />}
              onClick={() => canSendKyc && handleSendKyc()}
              disabled={!canSend || !canSendKyc}
              title={canSendKyc ? 'Send KYC form via email' : 'Restricted - requires CS role'}
            >
              {sending ? 'Sending...' : 'Send KYC'}
            </Button>
            {canVerifyKyc && (
              <Button
                variant="primary"
                className="bg-success hover:bg-success hover:opacity-90"
                icon={<ShieldCheck size={14} aria-hidden="true" />}
                onClick={() => onFlash('KYC verified - customer cleared for quotation')}
              >
                Verify KYC
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* ===== Printable form starts here ===== */}
      <div className="max-w-[820px] overflow-hidden rounded-card border border-line-soft bg-surface print:max-w-none print:rounded-none print:border-0">

        {/* Form header */}
        <div className="flex flex-wrap items-start justify-between gap-5 border-0 border-b border-line-soft bg-canvas px-8 pt-7 pb-6">
          <div className="flex items-center gap-3.5">
            <div aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-card bg-primary text-title font-black text-white">L</div>
            <div>
              <div className="text-title font-extrabold text-fg">ABC Logistics (Pvt) Ltd</div>
              <div className="mt-0.5 text-label text-fg-muted">Freight Forwarding &amp; Supply Chain Solutions</div>
            </div>
          </div>
          <div className="text-right">
            <h2 className="m-0 text-title font-bold text-primary">Know Your Customer (KYC) Form</h2>
            <div className="mt-1.5 flex justify-end gap-4 font-mono text-label text-fg-muted">
              <span>Date: {today}</span>
              <span>Ref: KYC-________</span>
            </div>
          </div>
        </div>

        <div className={INSTRUCTIONS}>
          Please complete all sections in <strong className="text-fg">BLOCK CAPITALS</strong>. Attach the required documents listed in Section C.
          Return the completed form to your designated Sales / Customer Service contact.
        </div>

        {/* Section A - Company Information */}
        <div className={SECTION}>
          <h3 className={SECTION_TITLE}>Section A - Company Information</h3>

          <div className={FIELD_GRID}>
            <div className="col-span-2">
              <label className={LABEL}>Company / Business Name</label>
              <div className={LINE} />
            </div>
            <div className="col-span-2">
              <label className={LABEL}>Business Registration Number</label>
              <div className={LINE} />
            </div>

            <div className="col-span-2">
              <label className={LABEL}>Registered Address</label>
              <div className={LINE} />
            </div>
            <div>
              <label className={LABEL}>City</label>
              <div className={LINE} />
            </div>
            <div>
              <label className={LABEL}>Country</label>
              <div className={LINE} />
            </div>
            <div>
              <label className={LABEL}>Postal Code</label>
              <div className={LINE} />
            </div>

            <div>
              <label className={LABEL}>Contact Person</label>
              <div className={LINE} />
            </div>
            <div>
              <label className={LABEL}>Designation</label>
              <div className={LINE} />
            </div>
            <div>
              <label className={LABEL}>Phone Number</label>
              <div className={LINE} />
            </div>
            <div>
              <label className={LABEL}>Email Address</label>
              <div className={LINE} />
            </div>
          </div>
        </div>

        {/* Section B - Trade Details */}
        <div className={SECTION}>
          <h3 className={SECTION_TITLE}>Section B - Trade Details</h3>

          <div className={FIELD_GRID}>
            <div className="col-span-2">
              <label className={LABEL}>Type of Business</label>
              <div className="mt-1 flex flex-wrap gap-2.5">
                {['Importer', 'Exporter', 'Both', 'Freight Forwarder', 'Other'].map(opt => (
                  <label key={opt} className={cn(OPTION_ITEM, 'gap-2 px-3 py-1.5')}>
                    <span className={OPTION_BOX} />
                    {opt}
                  </label>
                ))}
              </div>
            </div>

            <div className="col-span-2">
              <label className={LABEL}>Primary Commodities Handled</label>
              <div className={LINE} />
            </div>

            <div>
              <label className={LABEL}>Estimated Monthly Shipment Volume</label>
              <div className={LINE} />
            </div>
            <div>
              <label className={LABEL}>Preferred Container Types</label>
              <div className={LINE} />
            </div>

            <div className="col-span-2">
              <label className={LABEL}>Preferred Trade Lanes (Origin - Destination)</label>
              <div className={LINE} />
              <div className={cn(LINE, 'mt-2')} />
            </div>

            {/* Trade references */}
            <div className="col-span-2">
              <label className={LABEL}>Trade References</label>

              <div className="overflow-hidden rounded-card border border-line-soft">
                <div className={cn(REF_GRID, 'border-0 border-b border-line-soft bg-canvas text-label font-bold tracking-label text-fg-muted uppercase')}>
                  <span>#</span>
                  <span>Company Name</span>
                  <span>Contact Person</span>
                  <span>Phone / Email</span>
                </div>
                {[1, 2].map(n => (
                  <div key={n} className={cn(REF_GRID, 'items-center border-0 border-b border-line-soft text-control text-fg-muted last:border-b-0')}>
                    <span>{n}</span>
                    <div className={cn(LINE, 'h-7')} />
                    <div className={cn(LINE, 'h-7')} />
                    <div className={cn(LINE, 'h-7')} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Section C - Documents Checklist */}
        <div className={SECTION}>
          <h3 className={SECTION_TITLE}>Section C - Required Documents</h3>
          <div className={cn(INSTRUCTIONS, 'mb-3')}>
            Please attach certified copies of the following documents:
          </div>

          <div className="flex flex-col gap-2">
            {[
              'Business Registration Certificate',
              'Tax / VAT Registration Certificate',
              'National ID or Passport copy of Authorized Signatory',
              'Proof of Address (utility bill or bank statement, not older than 3 months)',
            ].map((doc, i) => (
              <label key={i} className={cn(OPTION_ITEM, 'gap-3 px-3.5 py-2.5')}>
                <span className={OPTION_BOX} />
                {doc}
              </label>
            ))}
          </div>
        </div>

        {/* Section D - Declaration & Signature */}
        <div className={cn(SECTION, 'print:break-inside-avoid')}>
          <h3 className={SECTION_TITLE}>Section D - Declaration &amp; Signature</h3>

          <div className="mb-5 rounded-card border border-line-soft bg-canvas px-5 py-4 text-control leading-relaxed text-fg-label print:bg-transparent">
            I hereby declare that the information provided in this form is true, complete, and accurate
            to the best of my knowledge. I understand that ABC Logistics (Pvt) Ltd reserves the right
            to verify any information provided and to request additional documentation as necessary.
            I agree to notify ABC Logistics promptly of any changes to the above information.
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="text-center">
              <div className="mb-2 h-14 border-0 border-b border-fg-muted" />
              <div className={SIG_LABEL}>Authorized Signature</div>
            </div>
            <div className="text-center">
              <div className="mb-2 h-14 border-0 border-b border-fg-muted" />
              <div className={SIG_LABEL}>Name &amp; Designation</div>
            </div>
            <div className="text-center">
              <div className="mb-2 h-14 border-0 border-b border-fg-muted" />
              <div className={SIG_LABEL}>Date</div>
            </div>
            <div className="text-center">
              <div className={cn(SIG_LABEL, 'flex h-20 items-center justify-center rounded-card border border-dashed border-fg-muted')}>Company Stamp</div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-canvas px-8 py-4 text-label text-fg-muted print:break-before-avoid print:break-inside-avoid print:bg-transparent print:py-2">
          <div>ABC Logistics (Pvt) Ltd - Confidential</div>
          <div>For internal use: Received by ____________ Date ____________ Verified by ____________</div>
        </div>

      </div>
    </div>
  )
}
