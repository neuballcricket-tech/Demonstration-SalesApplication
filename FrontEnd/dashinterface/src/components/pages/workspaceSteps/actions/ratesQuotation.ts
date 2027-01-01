// Rates and quotation: push an inquiry on, prepare a quotation, approve a quote.

import {
  WORKFLOW_STAGES, ROLE_LABELS, stageRoleLabel, type Inquiry, type WorkflowStage, type ContainerLine,
  type CompletedRateRequest,
} from '../../../../types'
import type { WorkspaceItem, QuotationOptionOverride } from '../types'
import { buildRateSection, quotationContainerLabel } from '../utils'
import type { UseWorkspaceActionsParams } from './params'

export function advanceWorkflowAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    activeRole, activeEmployee, roleSteps, setActiveStep, onAdvanceWorkflow, onLogActivity, onFlash,
    onStartRateCheck,
  } = p
  const { inquiry, container } = item.sourceData
  const resolvedNext = item.sourceData.nextStage as string
  onAdvanceWorkflow(inquiry.id, resolvedNext as WorkflowStage)
  const nextStageObj = WORKFLOW_STAGES.find(s => s.id === resolvedNext)!
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: `Completed ${WORKFLOW_STAGES.find(s => s.id === inquiry.workflow_stage)?.label}. Sent to ${stageRoleLabel(nextStageObj)}.`,
    ref_type: 'inquiry',
    ref_id: inquiry.id,
    customer_name: inquiry.customer_name,
    pushed_to: nextStageObj.roles[0],
    notes: `${inquiry.request} · ${inquiry.origin} → ${inquiry.destination}`,
  })
  // All inquiries go directly to Rate Check; open it immediately
  if (resolvedNext === 'rate-check') {
    onStartRateCheck(inquiry, container, 'cs-sales')
    return
  }
  // Map the destination workflow stage to the step that will handle items there
  const stageActionMap: Record<string, string> = {
    'rate-check': 'check-rates', 'procurement-request': 'check-inttra-rates',
    'quotation-prep': 'prepare-quotation', 'quotation-sent': 'send-to-customer',
    'customer-response': 'customer-response', 'booking-request': 'booking-request',
  }
  const destActionKind = stageActionMap[resolvedNext]
  const destStep = destActionKind ? roleSteps.find(s => s.actionKinds.includes(destActionKind)) : null
  const csOrSales = (r: string) => r === 'CS' || r === 'Sales'
  const nextRole = nextStageObj.roles[0]
  const crossDept = activeRole !== 'Admin' && nextRole !== activeRole &&
                    !(csOrSales(activeRole) && csOrSales(nextRole))
  onFlash(`${inquiry.id} sent to ${ROLE_LABELS[nextRole]}`,
    !crossDept && destStep ? { label: `Go to ${destStep.label}`, onClick: () => setActiveStep(destStep.key) } : undefined)
}

export function prepareQuotationAction(p: UseWorkspaceActionsParams, item: WorkspaceItem) {
  const {
    customers, linerList, activeEmployee, setActionModal, setFormNote, setQuotationContent, setQuoteCopied,
    setSelectedRateOptionIds, setBestRateOptionId, setOptionOverrides, setGlobalAdditionalCharges,
  } = p
  // Pre-fill quotation document from saved rate request data (fetched from backend)
  const { inquiry: qInq, container: qCont, rateRequest: rr } = item.sourceData as {
    inquiry: Inquiry; container: ContainerLine; rateRequest?: CompletedRateRequest
  }

  // Initialize all options as selected; pick the first as best by default
  if (rr && rr.options.length > 0) {
    const allIds = new Set(rr.options.filter(o => o.rate).map(o => o.option_id))
    setSelectedRateOptionIds(allIds)
    setBestRateOptionId(rr.options.find(o => o.rate)?.option_id ?? null)
  } else {
    setSelectedRateOptionIds(new Set())
    setBestRateOptionId(null)
  }

  const qCust = customers.find(c => c.name.toLowerCase() === qInq.customer_name.toLowerCase())

  // Initialize per-option overrides from customer's min_margin_pct
  const defaultMargin = qCust?.min_margin_pct ?? 0
  const overrides: Record<number, QuotationOptionOverride> = {}
  if (rr) {
    for (const opt of rr.options) {
      if (!opt.rate) continue
      overrides[opt.option_id] = {
        margin: defaultMargin,
        isPercentage: true,
        remark: opt.rate.note ?? opt.rate.special_remark ?? '',
        enabledSurchargeIds: [],
        additionalCharges: [],
      }
    }
  }
  setOptionOverrides(overrides)

  // Build rate section text from selected saved rate options
  const allOptionIds = rr?.options.filter(o => o.rate).map(o => o.option_id) ?? []
  const firstBest = allOptionIds[0] ?? null
  const rateSection = buildRateSection(rr, allOptionIds, firstBest, linerList, item.previousContext)

  // Container / route details
  const dest = qCont?.destination || qInq.destination
  const containerLabel = quotationContainerLabel(qInq, qCont)
  const commodityLabel = qCont?.commodityType ? ` · ${qCont.commodityType}` : qInq.commodity_type ? ` · ${qInq.commodity_type}` : ''
  const today = new Date().toISOString().slice(0, 10)

  setQuotationContent(
`FREIGHT QUOTATION

To: ${qInq.customer_name}${qCust?.tier ? ` (${qCust.tier})` : ''}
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
  setQuoteCopied(false)
  setFormNote('')
  setGlobalAdditionalCharges([])
  setActionModal(item)
}

export function approveQuoteSubmit(p: UseWorkspaceActionsParams, modal: WorkspaceItem) {
  const { activeRole, activeEmployee, formNote, formDecision, onSetQuoteStatus, onLogActivity } = p
  const { quote } = modal.sourceData
  const approved = formDecision === 'approve'
  onSetQuoteStatus(quote.id, approved ? 'Approved' : 'Lost')
  onLogActivity({
    actor_role: activeRole,
    actor_id: activeEmployee.id,
    action: approved ? `Approved quotation ${quote.id}` : `Rejected quotation ${quote.id}`,
    ref_type: 'quote',
    ref_id: quote.id,
    customer_name: quote.customer_name,
    pushed_to: approved ? 'CS' : 'Sales',
    notes: formNote || (approved ? 'Quotation approved by Finance.' : 'Rejected.'),
  })
}
