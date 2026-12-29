import type { ReactNode } from "react"
import { ShieldCheck } from "lucide-react"
import type { KycPendingClient } from "../../../../api"
import type { WorkspaceItem } from "../types"
import { Button, Checkbox, DatePicker, Field, Input, Select, type Option } from "../../../ui"
import { cn } from "../../../../lib/cn"
import { StepHeader, SectionHead, RegistryValue } from "../shared/components"
import { HiddenValue } from "../../../shared/HiddenValue"
import { isMasked } from "../../../../lib/masked"
import type { StepContext } from "./context"

const KYC_CLIENT_TYPE_OPTIONS: Option[] = ['Shipper', 'Buyer', 'Agent', 'Trader'].map(v => ({ value: v, label: v }))
const KYC_CURRENCY_OPTIONS: Option[] = ['USD', 'LKR', 'EUR', 'GBP'].map(v => ({ value: v, label: v }))

export function renderSendKycStep(stepCtx: StepContext, actionModal: WorkspaceItem): ReactNode {
  const {
    kycBrNumber, setKycBrNumber, kycParentOrg, setKycParentOrg, kycDeadline, setKycDeadline, kycCliType,
    setKycCliType, kycCurrency, setKycCurrency, kycWebsite, setKycWebsite, kycSvatNo, setKycSvatNo, kycTaxExemptions,
    setKycTaxExemptions, kycSeaImports, setKycSeaImports, kycSeaExports, setKycSeaExports, kycTradeLanes,
    setKycTradeLanes, kycForwarding, setKycForwarding, kycCrossTrade, setKycCrossTrade, kycAirImports,
    setKycAirImports, kycAirExports, setKycAirExports, kycGeneralCargo, setKycGeneralCargo, kycDangerousGoods,
    setKycDangerousGoods, kycPerishableGoods, setKycPerishableGoods, kycDocBrForm, setKycDocBrForm, kycDocVatCert,
    setKycDocVatCert, kycDocSvatCert, setKycDocSvatCert, kycDocTinCert, setKycDocTinCert, kycDocForm20,
    setKycDocForm20,
    kycAddrLine1, setKycAddrLine1, kycAddrLine2, setKycAddrLine2, kycCountryCode, setKycCountryCode,
    kycPostalCode, setKycPostalCode, kycInttraCompanyId, setKycInttraCompanyId,
    formNote, setFormNote, handleModalSubmit,
  } = stepCtx
  const kycClient = actionModal.sourceData.kycClient as KycPendingClient | undefined
  return (
    <div className="flex flex-col gap-4">
      <StepHeader icon={<ShieldCheck size={14} aria-hidden="true" />} title="KYC - CHECK DOCUMENTS" />

      {/* Pre-fetched client registry data */}
      {kycClient && (() => {
        const address = [kycClient.addr_street_ln, kycClient.addr_city, kycClient.addr_country].filter(Boolean).join(', ')
        return (
          <div className="rounded-card border border-l-[3px] border-line-soft border-l-accent bg-canvas px-3.5 py-3">
            <div className="mb-2.5 text-label font-bold tracking-label text-accent uppercase">From Client Registry</div>
            <div className="grid grid-cols-3 gap-x-4 gap-y-1.5">
              {kycClient.vat_no && <RegistryValue label="VAT No." strong>{kycClient.vat_no}</RegistryValue>}
              {kycClient.tin && <RegistryValue label="TIN" strong>{kycClient.tin}</RegistryValue>}
              {kycClient.credit_limit != null && <RegistryValue label="Credit Limit" strong>{kycClient.credit_limit.toLocaleString()}</RegistryValue>}
              {isMasked(kycClient, 'credit_limit') && <RegistryValue label="Credit Limit"><HiddenValue hint="Only Finance can see or change this." /></RegistryValue>}
              {address && <RegistryValue label="Address" className="col-span-full">{address}</RegistryValue>}
            </div>
          </div>
        )
      })()}

      {/* Client Information */}
      <section className="flex flex-col gap-3">
        <SectionHead>Client Information</SectionHead>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Field label="Customer">
            {ids => <Input {...ids} value={actionModal.customerName} disabled />}
          </Field>
          <Field label="BR Number" required>
            {ids => <Input {...ids} value={kycBrNumber} onChange={e => setKycBrNumber(e.target.value)} placeholder="e.g. PV 12345" autoFocus />}
          </Field>
          <Field label="Parent Organisation">
            {ids => <Input {...ids} value={kycParentOrg} onChange={e => setKycParentOrg(e.target.value)} placeholder="If subsidiary, enter parent name" />}
          </Field>
          <Field label="Client Type" required>
            {ids => <Select {...ids} value={kycCliType} onChange={setKycCliType} placeholder="Select type..." options={KYC_CLIENT_TYPE_OPTIONS} />}
          </Field>
          <Field label="Currency" required>
            {ids => <Select {...ids} value={kycCurrency} onChange={setKycCurrency} options={KYC_CURRENCY_OPTIONS} />}
          </Field>
          <Field label="Document Submission Deadline" required>
            {ids => <DatePicker {...ids} value={kycDeadline} onChange={setKycDeadline} />}
          </Field>
          <Field label="Website">
            {ids => <Input {...ids} value={kycWebsite} onChange={e => setKycWebsite(e.target.value)} placeholder="https://..." />}
          </Field>
          <Field label="SVAT No.">
            {ids => <Input {...ids} value={kycSvatNo} onChange={e => setKycSvatNo(e.target.value)} placeholder="SVAT registration number" />}
          </Field>
          <Field label="Tax Exemptions" className="col-span-full">
            {ids => <Input {...ids} value={kycTaxExemptions} onChange={e => setKycTaxExemptions(e.target.value)} placeholder="e.g. N/A, BOI exemption..." />}
          </Field>
        </div>
      </section>

      {/* Address & INTTRA */}
      <section className="flex flex-col gap-3">
        <SectionHead>Address & INTTRA</SectionHead>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Field label="Address Line 1" className="col-span-full">
            {ids => <Input {...ids} value={kycAddrLine1} onChange={e => setKycAddrLine1(e.target.value)} placeholder="Street address" />}
          </Field>
          <Field label="Address Line 2" className="col-span-full">
            {ids => <Input {...ids} value={kycAddrLine2} onChange={e => setKycAddrLine2(e.target.value)} placeholder="Building, floor, unit (optional)" />}
          </Field>
          <Field label="Country Code">
            {ids => <Input {...ids} value={kycCountryCode} onChange={e => setKycCountryCode(e.target.value)} placeholder="e.g. LK, US, GB" />}
          </Field>
          <Field label="Postal Code">
            {ids => <Input {...ids} value={kycPostalCode} onChange={e => setKycPostalCode(e.target.value)} placeholder="e.g. 10100" />}
          </Field>
          <Field label="INTTRA Company ID" className="col-span-full">
            {ids => <Input {...ids} value={kycInttraCompanyId} onChange={e => setKycInttraCompanyId(e.target.value)} placeholder="INTTRA company identifier" />}
          </Field>
        </div>
      </section>

      {/* Services Required */}
      <section className="flex flex-col gap-3">
        <SectionHead>Services Required</SectionHead>
        <div className="grid grid-cols-2 gap-x-6 gap-y-2">
          {([
            ['Sea Imports', kycSeaImports, setKycSeaImports],
            ['Sea Exports', kycSeaExports, setKycSeaExports],
            ['Trade Lanes', kycTradeLanes, setKycTradeLanes],
            ['Forwarding', kycForwarding, setKycForwarding],
            ['Cross Trade', kycCrossTrade, setKycCrossTrade],
            ['Air Imports', kycAirImports, setKycAirImports],
            ['Air Exports', kycAirExports, setKycAirExports],
            ['General Cargo', kycGeneralCargo, setKycGeneralCargo],
            ['Dangerous Goods', kycDangerousGoods, setKycDangerousGoods],
            ['Perishable Goods', kycPerishableGoods, setKycPerishableGoods],
          ] as [string, boolean, (v: boolean) => void][]).map(([label, val, setter]) => (
            <Checkbox key={label} checked={val} onChange={setter}>{label}</Checkbox>
          ))}
        </div>
      </section>

      {/* Document Checklist */}
      <section className="flex flex-col gap-3">
        <SectionHead>Document Checklist</SectionHead>
        <div className="flex flex-col gap-2 rounded-card border border-line-soft bg-canvas px-3.5 py-3">
          {([
            ['BR Form', kycDocBrForm, setKycDocBrForm],
            ['VAT Certificate', kycDocVatCert, setKycDocVatCert],
            ['SVAT Certificate', kycDocSvatCert, setKycDocSvatCert],
            ['TIN Certificate', kycDocTinCert, setKycDocTinCert],
            ['Form 20', kycDocForm20, setKycDocForm20],
          ] as [string, string, (v: string) => void][]).map(([label, val, setter]) => {
            const received = val === 'true'
            return (
              <Checkbox key={label} checked={received} onChange={checked => setter(checked ? 'true' : 'false')} className="flex w-full">
                <span className={cn(received && 'font-semibold text-success')}>{label}</span>
                <span className={cn('ml-auto text-label font-semibold', received ? 'text-success' : 'text-fg-muted')}>{received ? 'Received' : 'Pending'}</span>
              </Checkbox>
            )
          })}
        </div>
      </section>

      <Field label="Notes (optional)">
        {ids => <Input {...ids} value={formNote} onChange={e => setFormNote(e.target.value)} placeholder="Any additional notes..." />}
      </Field>

      {/* Submit button */}
      <div className="flex justify-end">
        <Button variant="primary" icon={<ShieldCheck size={14} aria-hidden="true" />}
          disabled={!kycBrNumber.trim() || !kycCliType || !kycDeadline}
          onClick={handleModalSubmit}>
          Submit KYC Request
        </Button>
      </div>
    </div>
  )
}
