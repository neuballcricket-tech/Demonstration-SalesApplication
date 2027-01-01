// Send quote and customer response: open the forms (their submits stay inline in useWorkspaceActions).

import type { Inquiry, ContainerLine, CompletedRateRequest } from '../../../../types'
import type { QuotationOptionRow } from '../../../../api'
import type { WorkspaceItem, QuotationOptionOverride } from '../types'
import { buildRateSection, quotationContainerLabel } from '../utils'
import type { UseWorkspaceActionsParams } from './params'

export function sendToCustomerAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    customers, linerList, activeEmployee, quotationContent, selectedRateOptionIds, bestRateOptionId,
    optionOverrides, setActionModal, setFormNote, setQuotationContent, setSelectedRateOptionIds,
    setBestRateOptionId, setOptionOverrides, setSendMethod, setWaConfirmed, setEmailConfirmed,
    setDraftCollapsed, setCustomerContactEmail, setCustomerContactPhone, setQuotationSending,
  } = p
  // CS sends quotation to customer - pre-fill contact details if available
  setFormNote('')
  const sendCust = customers.find(c => c.name.toLowerCase() === item.customerName.toLowerCase())
  setCustomerContactEmail(sendCust?.contact_email ?? '')
  setCustomerContactPhone(sendCust?.contact_phone ?? '')
  setSendMethod(sendCust?.contact_email ? 'email' : 'whatsapp')
  setWaConfirmed(false)
  setEmailConfirmed(false)
  setDraftCollapsed(false)   // start expanded so email/quotation preview is visible
  setQuotationSending(false)

  // Auto-hydrate rate option selections if not already set
  // (handles direct navigation to step 5 or page refresh)
  const stcRr = item.sourceData.rateRequest as CompletedRateRequest | undefined
  if (stcRr?.options && selectedRateOptionIds.size === 0) {
    const allIds = new Set(stcRr.options.filter(o => o.rate).map(o => o.option_id))
    setSelectedRateOptionIds(allIds)
    if (bestRateOptionId === null && allIds.size > 0) {
      setBestRateOptionId([...allIds][0])
    }
    // Initialize per-option margin overrides
    if (Object.keys(optionOverrides).length === 0) {
      const defaultMargin = sendCust?.min_margin_pct ?? 0
      const ovr: Record<number, QuotationOptionOverride> = {}
      for (const opt of stcRr.options) {
        if (!opt.rate) continue
        ovr[opt.option_id] = { margin: defaultMargin, isPercentage: true, remark: opt.rate.note ?? opt.rate.special_remark ?? '', enabledSurchargeIds: [], additionalCharges: [] }
      }
      setOptionOverrides(ovr)
    }
  }

  // Rebuild quotation preview text if empty (page refresh / direct navigation)
  if (!quotationContent && stcRr) {
    const qInq = item.sourceData.inquiry as Inquiry
    const qCont = item.sourceData.container as ContainerLine | undefined
    const allOptIds = stcRr.options.filter(o => o.rate).map(o => o.option_id)
    const rateSection = buildRateSection(stcRr, allOptIds, allOptIds[0] ?? null, linerList, item.previousContext)
    const dest = qCont?.destination || qInq.destination
    const containerLabel = quotationContainerLabel(qInq, qCont)
    const commodityLabel = qCont?.commodityType ? ` · ${qCont.commodityType}` : qInq.commodity_type ? ` · ${qInq.commodity_type}` : ''
    const today = new Date().toISOString().slice(0, 10)
    setQuotationContent(
`FREIGHT QUOTATION

To: ${qInq.customer_name}${sendCust?.tier ? ` (${sendCust.tier})` : ''}
Date: ${today}
Reference: ${qInq.id}

Dear ${qInq.customer_name},

Thank you for your freight enquiry. We are pleased to offer the following:

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
SHIPMENT DETAILS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Route:       ${qInq.origin} → ${dest}
Cargo:       ${containerLabel}${commodityLabel}${qInq.incoterm ? `\nIncoterm:    ${qInq.incoterm}` : ''}${qInq.cargo_ready_date ? `\nCargo Ready: ${qInq.cargo_ready_date}` : ''}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
RATE OPTIONS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${rateSection}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
TERMS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• Validity: 14 days from date of this quotation
• Rates subject to space and equipment availability
• Port surcharges, customs, and inland haulage quoted separately unless stated above

Please confirm your preferred option at your earliest convenience.

Best regards,
${activeEmployee.name}
CLSynergy (Pvt) Ltd`
    )
  }

  setActionModal(item)
}

export function customerResponseAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    setActionModal, setFormNote, setCustomerDecision, setQuotationOptions, setAcceptedOptionIds,
    setQuotationOptionsLoading,
  } = p
  setFormNote('')
  setCustomerDecision('accepted')
  setQuotationOptions([])
  setAcceptedOptionIds({})
  setQuotationOptionsLoading(false)
  // Use pre-loaded options from sentQuotations (passed via sourceData)
  const sentOpts = item.sourceData?.sentOptions as Array<{
    option_id: number | null; rate_id: number | null
    cont_id?: number | null; liner_name?: string | null; com_type?: string | null; description?: string | null
    origin: string; destination: string; qty: number | null; container_type: string | null
    vessel: string | null; voyage: string | null
    amt: number | null; remark: string | null
    margin: number | null; is_percentage: boolean | null
    final_amt: number | null; option_currency: string | null
    rate_type: string | null; schedule_id: number | null
    vessel_name: string | null; voyage_number: string | null
    vessel_etd: string | null; lin_id: number | null
  }> | undefined
  if (sentOpts && sentOpts.length > 0) {
    // Map sentQuotation rows into the shape expected by quotationOptions
    const opts = sentOpts
      .filter(o => o.option_id != null)
      .map(o => ({
        ...o,
        option_id: o.option_id!,
        rate_id: o.rate_id,
        vessel: o.vessel ?? o.vessel_name,
        voyage: o.voyage ?? o.voyage_number,
        amt: o.amt,
        remark: o.remark,
        margin: o.margin,
        is_percentage: o.is_percentage,
        final_amt: o.final_amt,
        currency: o.option_currency,
        rate_type: o.rate_type,
        schedule_id: o.schedule_id,
        vessel_etd: o.vessel_etd,
        lin_id: o.lin_id,
      }))
    // Only the option fields are read downstream (Customer Response reads currency, rate_type and vessel_etd too); quote-level fields are not available here
    setQuotationOptions(opts as unknown as QuotationOptionRow[])
    if (opts.length === 1 && opts[0].cont_id) setAcceptedOptionIds({ [opts[0].cont_id]: opts[0].option_id })
  }
  setActionModal(item)
}
