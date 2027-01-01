import { buildAcceptedOptions } from './quotationAcceptance'
// ---------------------------------------------------------------------------
// useWorkspaceActions -- extracted from Workspace.tsx
// Case bodies live in ./actions/ (one file per step group). The modal cases that await an API
// call (the quotation/KYC submits, confirm-liner-booking, and the booking saves that App now
// awaits) keep the await inline in handleModalSubmit: return keeps the form open, break closes it.
// This is a plain factory function (not a React hook) that returns callbacks.
// ---------------------------------------------------------------------------

import type { Booking, Inquiry, WorkflowStage, ContainerLine, CompletedRateRequest } from '../../../types'
import {
  apiCreateKycRequest, apiCreateQuotation, apiPatchQuotation, apiMarkQuotationSent,
  apiRecordQuotationResponse, apiUpdateKycStage, apiUploadQuotationDocument, BACKEND_ACTOR_ID,
  apiSubmitInttraBooking, apiValidateInttraBooking,
  type QuotationOptionPayload, type KycRequestRecord,
} from '../../../api'
import type { WorkspaceItem } from './types'
import { buildQuotationHtml, generateQuotationPdfBlob } from './utils'
import { roundMoney } from '../../../lib/money'
import { buildInttraPayload } from './inttraForm'
import type { UseWorkspaceActionsParams } from './actions/params'
import { errorText, saveQuotationId, lookupQuotationId } from './actions/shared'
import {
  sendKycAction,
} from './actions/kyc'
import {
  advanceWorkflowAction, prepareQuotationAction, approveQuoteSubmit,
} from './actions/ratesQuotation'
import {
  sendToCustomerAction, customerResponseAction,
} from './actions/sendQuote'
import {
  acknowledgeProcurementAction, bookingRequestAction, reviewBookingRequestAction,
  confirmLinerBookingAction, confirmBookingAction, saveVesselScheduleAction, createVesselBookingAction,
  bookingRequestPayload, bookingRequestSubmit, reviewBookingRequestSubmit, confirmLinerBookingSubmit, confirmBookingSubmit,
} from './actions/booking'
import {
  requestSiAction, submitSiAction, saveDraftBlAction, generateSiAction, createHblAction, createBlAction,
  blApprovalAction, recordMasterBlAction, createHouseBlAction, requestSiSubmit, submitSiSubmit,
  saveDraftBlSubmit, generateSiSubmit, createHblSubmit, createBlSubmit, blApprovalSubmit,
  recordMasterBlSubmit, createHouseBlSubmit,
} from './actions/siBl'
import {
  attachReleaseOrderAction, releaseBookingAction, recordCutoffAction, sendPreAdviceAction,
  sendPreAlertAction, attachReleaseOrderSubmit, releaseBookingSubmit, recordCutoffSubmit,
  sendPreAdviceSubmit, sendPreAlertSubmit,
} from './actions/releaseCutoff'

export type { UseWorkspaceActionsParams } from './actions/params'
export { lookupQuotationId } from './actions/shared'
export { buildInttraPayload } from './inttraForm'

// The backend sends kyc_id null for now; then the client identifies the request (its stage is per client)
const isSameKycRequest = (a: KycRequestRecord, b: KycRequestRecord) =>
  b.kyc_id != null ? a.kyc_id === b.kyc_id : a.cli_id === b.cli_id

// ---------------------------------------------------------------------------
// Factory function
// ---------------------------------------------------------------------------

export function useWorkspaceActions(p: UseWorkspaceActionsParams) {
  const {
    customers, clientList, linerList, activeRole, activeEmployee, roleSteps, actionModal, selectedItem,
    formNote, formDecision, lastQuotationId, quotationContent, selectedRateOptionIds, bestRateOptionId,
    optionOverrides, globalAdditionalCharges, sendMethod, customerContactEmail, customerContactPhone, customerDecision,
    acceptedOptionIds, kycBrNumber, kycParentOrg, kycDeadline, kycCliType, kycCurrency, kycWebsite,
    kycSvatNo, kycTaxExemptions, kycSeaImports, kycSeaExports, kycTradeLanes, kycForwarding, kycCrossTrade,
    kycAirImports, kycAirExports, kycGeneralCargo, kycDangerousGoods, kycPerishableGoods, kycDocBrForm,
    kycDocVatCert, kycDocSvatCert, kycDocTinCert, kycDocForm20,
    kycAddrLine1, kycAddrLine2, kycCountryCode, kycPostalCode, kycInttraCompanyId,
    setActionModal, setActiveStep,
    setFormVessel, setFormVoyage, setFormNote, setFormDecision, setKycSending, setLastQuotationId,
    onAdvanceWorkflow, onUpdateCustomerKyc, onLogActivity, onFlash, onStartRateCheck,
    onSetKycPendingClients, onSetKycRequests, onRefreshKycRequests,
    procBookingTab, inttraField, setInttraLoading, setInttraError, onConfirmBooking,
    bkShippingLine, bkVessel, bkVoyage, bkRaNumber, roFields, formVessel, formVoyage, linerBooked,
    onCreateBooking, onMarkRaAssigned, onAttachReleaseOrder, onReleaseBooking,
  } = p

  const handleAction = async (item: WorkspaceItem) => {
    switch (item.actionKind) {
      case 'advance-workflow':
        advanceWorkflowAction(p, item)
        break
      case 'acknowledge-procurement':
        acknowledgeProcurementAction(p, item)
        break
      case 'check-rates': {
        const { inquiry, container } = item.sourceData
        onStartRateCheck(inquiry, container, 'cs-sales')
        return
      }
      case 'check-inttra-rates': {
        const { inquiry, container } = item.sourceData
        onStartRateCheck(inquiry, container, 'procurement')
        return
      }
      case 'prepare-quotation':
        prepareQuotationAction(p, item)
        break
      case 'send-to-customer':
        sendToCustomerAction(p, item)
        break
      case 'customer-response':
        customerResponseAction(p, item)
        break
      case 'booking-request':
        bookingRequestAction(p, item)
        break
      case 'review-booking-request':
        reviewBookingRequestAction(p, item)
        break
      case 'attach-release-order':
        attachReleaseOrderAction(p, item)
        break
      case 'confirm-liner-booking':
        confirmLinerBookingAction(p, item)
        break
      case 'confirm-booking':
        confirmBookingAction(p, item)
        break
      case 'release-booking':
        releaseBookingAction(p, item)
        break
      case 'record-cutoff':
        recordCutoffAction(p, item)
        break
      case 'request-si':
        requestSiAction(p, item)
        break
      case 'submit-si':
        submitSiAction(p, item)
        break
      case 'save-vessel-schedule':
        saveVesselScheduleAction(p, item)
        break
      case 'create-vessel-booking':
        createVesselBookingAction(p, item)
        break
      case 'save-draft-bl':
        saveDraftBlAction(p, item)
        break
      case 'generate-si':
        generateSiAction(p, item)
        break
      case 'create-hbl':
        createHblAction(p, item)
        break
      case 'create-bl':
        createBlAction(p, item)
        break
      case 'send-pre-advice':
        sendPreAdviceAction(p, item)
        break
      case 'send-pre-alert':
        sendPreAlertAction(p, item)
        break
      case 'bl-approval':
        blApprovalAction(p, item)
        break
      case 'record-master-bl':
        recordMasterBlAction(p, item)
        break
      case 'create-house-bl':
        createHouseBlAction(p, item)
        break
      case 'send-kyc':
        sendKycAction(p, item)
        break
      default:
        // Actions needing a form modal
        setFormVessel('')
        setFormVoyage('')
        setFormNote('')
        setFormDecision('approve')
        setKycSending(false)
        setActionModal(item)
        break
    }

  }

  // item: the step being submitted. The modal passes actionModal; the inline panel passes the
  // selected item's own actionModal (or null), so a stale actionModal from another item is never sent.
  const handleModalSubmit = async (item: WorkspaceItem | null = actionModal) => {
    // attach-release-order renders inline without requiring actionModal - allow it through
    const effectiveKind = item?.actionKind ?? (selectedItem?.actionKind === 'attach-release-order' ? 'attach-release-order' : null)
    if (!effectiveKind) return
    // Compute next-step action for interactive toast navigation
    // Skip for actions that push work to a different department (unless Admin who sees all)
    // prepare-quotation is handled entirely within Sales (no email/WA sending) so it stays in-dept for toast navigation
    const crossDeptActions = new Set(['send-kyc', 'verify-kyc', 'check-rates', 'check-inttra-rates', 'booking-request'])
    const nextStepAction = (() => {
      if (activeRole !== 'Admin' && crossDeptActions.has(effectiveKind)) return undefined
      const cur = roleSteps.find(s => s.actionKinds.includes(effectiveKind))
      const nxt = cur ? roleSteps.find(s => s.stepNumber === cur.stepNumber + 1) : null
      return nxt ? { label: `Go to ${nxt.label}`, onClick: () => setActiveStep(nxt.key) } : undefined
    })()
    // Every kind except attach-release-order is only reachable with an item
    // (see effectiveKind above), so `modal` is the submitted item whenever it is set.
    const modal = item ?? selectedItem
    if (!modal) return
    // The helpers below read p.actionModal; give them the submitted item
    const q: UseWorkspaceActionsParams = { ...p, actionModal: item }
    switch (effectiveKind) {
      case 'send-kyc': {
        const { customer, inquiry: kycInquiry, kycClient: pendingKycClient } = modal.sourceData
        // Resolve backend cli_id: prefer kycClient.cli_id, fall back to clientList name lookup
        let cli_id: number | undefined
        if (pendingKycClient?.cli_id) {
          cli_id = pendingKycClient.cli_id
        } else {
          const lookupName = pendingKycClient?.name ?? customer?.name
          const kycClientRecord = lookupName
            ? clientList.find(c => c.name.toLowerCase() === lookupName.toLowerCase())
            : undefined
          cli_id = kycInquiry?.cli_id ?? kycClientRecord?.cli_id
        }
        if (!cli_id) {
          console.warn('[Workspace] KYC submit skipped - cli_id is undefined. sourceData:', modal.sourceData)
          onFlash(`Could not send the KYC request: ${modal.customerName} has no saved client record yet`)
          return  // keep the form open with the user's input
        }
        {
          setKycSending(true)
          try {
            console.log('[Workspace] Creating KYC request for cli_id:', cli_id)
            await apiCreateKycRequest(cli_id, {
              br_number: kycBrNumber,
              parent_organization: kycParentOrg || undefined,
              emp_id_sales: activeRole === 'Sales' ? BACKEND_ACTOR_ID : undefined,
              emp_id_cs:    activeRole === 'CS'    ? BACKEND_ACTOR_ID : undefined,
              document_submission_deadline: kycDeadline,
              cli_type: kycCliType,
              currency: kycCurrency,
              website:  kycWebsite  || undefined,
              svat_no:  kycSvatNo   || undefined,
              tax_exemptions: kycTaxExemptions,
              sea_imports:      kycSeaImports,
              sea_exports:      kycSeaExports,
              trade_lanes:      kycTradeLanes,
              forwarding:       kycForwarding,
              cross_trade:      kycCrossTrade,
              air_imports:      kycAirImports,
              air_exports:      kycAirExports,
              general_cargo:    kycGeneralCargo,
              dangerous_goods:  kycDangerousGoods,
              perishable_goods: kycPerishableGoods,
              address_line_1:    kycAddrLine1    || undefined,
              address_line_2:    kycAddrLine2    || undefined,
              country_code:      kycCountryCode  || undefined,
              postal_code:       kycPostalCode   || undefined,
              inttra_company_id: kycInttraCompanyId || undefined,
              docs: {
                cli_id,
                br_form:          kycDocBrForm,
                vat_certificate:  kycDocVatCert,
                svat_certificate: kycDocSvatCert,
                tin_certificate:  kycDocTinCert,
                form20:           kycDocForm20,
              },
            })
            console.log('[Workspace] KYC request created, refreshing data')
            if (pendingKycClient) {
              // Remove from pending queue so the item disappears immediately
              onSetKycPendingClients(prev => prev.filter(c => c.cli_id !== pendingKycClient.cli_id))
            }
            // Re-fetch KYC data so frontend picks up the backend's stage advancement
            onRefreshKycRequests()
          } catch (err) {
            console.error('[Workspace] KYC request failed:', err)
            onFlash(`Could not send the KYC request: ${errorText(err)}`)
            return  // keep the form open with the user's input
          } finally {
            setKycSending(false)
          }
        }
        const customerName = pendingKycClient?.name ?? customer?.name ?? modal.customerName
        if (!pendingKycClient) {
          // Legacy flow: update local customer record and advance inquiry
          if (customer) onUpdateCustomerKyc(customer.name, 'pending_customer')
          if (kycInquiry) onAdvanceWorkflow(kycInquiry.id, 'kyc-verification' as WorkflowStage)
        }
        onLogActivity({
          actor_role: activeRole,
          actor_id: activeEmployee.id,
          action: `KYC documents checked for ${customerName}. KYC request submitted. Sent to Finance for final verification.`,
          ref_type: 'inquiry',
          ref_id: kycInquiry?.id ?? customer?.id ?? `CLI-${cli_id ?? ''}`,
          customer_name: customerName,
          pushed_to: 'Finance',
          notes: formNote || `KYC request created - BR: ${kycBrNumber}`,
        })
        onFlash(`KYC request created for ${customerName} - sent to Finance`, nextStepAction)
        break
      }
      case 'verify-kyc': {
        const { kycRequest } = modal.sourceData
        const kycCliId = kycRequest?.cli_id
        const kycCustomerName = kycRequest?.name ?? modal.customerName
        const approved = formDecision === 'approve'
        if (approved) {
          // Mark KYC completed in backend
          if (kycCliId) {
            try {
              await apiUpdateKycStage(kycCliId, 'kyc_approved')
            } catch (err) {
              console.error('[Workspace] update KYC stage failed:', err)
              onFlash(`Could not verify KYC for ${kycCustomerName}: ${errorText(err)}`)
              return  // keep the form open with the user's input
            }
          }
          // Remove from Finance's review queue locally
          if (kycRequest) {
            onSetKycRequests(prev => prev.filter(r => !isSameKycRequest(r, kycRequest)))
          }
          // Update local customer record if present
          const matchedCustomer = customers.find(c => c.name.toLowerCase() === kycCustomerName.toLowerCase())
          if (matchedCustomer) onUpdateCustomerKyc(matchedCustomer.name, 'approved')
          onLogActivity({
            actor_role: activeRole,
            actor_id: activeEmployee.id,
            action: `KYC verified for ${kycCustomerName}. Customer cleared for rate check.`,
            ref_type: 'inquiry',
            ref_id: `CLI-${kycCliId ?? ''}`,
            customer_name: kycCustomerName,
            pushed_to: 'CS',
            notes: formNote || 'KYC documents verified and approved.',
          })
          onFlash(`KYC verified for ${kycCustomerName}`, nextStepAction)
        } else {
          // Reject - reset to uninitiated so CS's pending queue picks it up again
          if (kycCliId) {
            try {
              await apiUpdateKycStage(kycCliId, 'kyc_rejected')
            } catch (err) {
              console.error('[Workspace] update KYC stage (reject) failed:', err)
              onFlash(`Could not return KYC for ${kycCustomerName} to CS: ${errorText(err)}`)
              return  // keep the form open with the user's input
            }
          }
          // Remove from Finance's review queue locally
          if (kycRequest) {
            onSetKycRequests(prev => prev.filter(r => !isSameKycRequest(r, kycRequest)))
          }
          onLogActivity({
            actor_role: activeRole,
            actor_id: activeEmployee.id,
            action: `KYC flagged for ${kycCustomerName}. Returned to CS for resubmission.`,
            ref_type: 'inquiry',
            ref_id: `CLI-${kycCliId ?? ''}`,
            customer_name: kycCustomerName,
            pushed_to: 'CS',
            notes: formNote || 'KYC documents need resubmission.',
          })
          onFlash(`KYC flagged - ${kycCustomerName} returned to CS`, nextStepAction)
        }
        break
      }
      case 'prepare-quotation': {
        const { inquiry, rateRequest: saveRr, container: pqContainer } = modal.sourceData as {
          inquiry: Inquiry; rateRequest?: CompletedRateRequest; container?: ContainerLine
        }
        if (!saveRr?.options.some(opt => opt.rate && selectedRateOptionIds.has(opt.option_id))) {
          onFlash('Select a matching rate before saving the quotation')
          return
        }
        // Create quotation record in backend (status = in_prep).
        // Do NOT mark as sent here - that happens in the send-to-customer step.
        if (inquiry.inq_id) {
          const today = new Date().toISOString().slice(0, 10)
          const deadline = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)

          // Build quotation options from the selected rate request options
          const quotationOptions: QuotationOptionPayload[] = []
          const globalTotal = (globalAdditionalCharges ?? []).reduce((s, c) => s + c.amount, 0)
          // Everything goes into subtotal before margin
          const pqComputeFinal = (optId: number, baseRate: number) => {
            const ovr = optionOverrides[optId]
            if (!ovr) return baseRate
            const opt = saveRr?.options.find(o => o.option_id === optId)
            const surchargeTotal = (opt?.rate?.surcharges ?? [])
              .filter(s => ovr.enabledSurchargeIds.includes(s.sur_id))
              .reduce((sum, s) => sum + parseFloat(s.amt), 0)
            const perOptionAdditional = (ovr.additionalCharges ?? []).reduce((s, c) => s + c.amount, 0)
            const subtotal = baseRate + surchargeTotal + perOptionAdditional + globalTotal
            return ovr.isPercentage ? subtotal * (1 + ovr.margin / 100) : subtotal + ovr.margin
          }
          if (saveRr) {
            for (const opt of saveRr.options) {
              if (!opt.rate || !selectedRateOptionIds.has(opt.option_id)) continue
              if (opt.cont_id == null) {
                onFlash('This rate option is missing its container. Recheck rates before saving the quotation.')
                return
              }
              const ovr = optionOverrides[opt.option_id] ?? { margin: 0, isPercentage: true, remark: '', enabledSurchargeIds: [], additionalCharges: [] }
              const baseAmt = opt.rate.rate ?? 0
              const surchargeTotal = (opt.rate.surcharges ?? [])
                .filter(s => ovr.enabledSurchargeIds.includes(s.sur_id))
                .reduce((sum, s) => sum + parseFloat(s.amt), 0)
              const perOptionAdditional = (ovr.additionalCharges ?? []).reduce((s, c) => s + c.amount, 0)
              const subtotal = baseAmt + surchargeTotal + perOptionAdditional + globalTotal
              const finalAmt = ovr.isPercentage
                ? subtotal * (1 + ovr.margin / 100)
                : subtotal + ovr.margin
              quotationOptions.push({
                inq_id: inquiry.inq_id,
                rate_id: opt.rate_id,
                option_id: opt.option_id,
                cont_id: opt.cont_id,
                is_accepted: false,
                amt: baseAmt,
                currency: opt.rate.currency ?? 'USD',
                vessel: opt.rate.vessel_name ?? opt.vessel_name ?? undefined,
                voyage: opt.rate.voyage ?? opt.voyage_number ?? undefined,
                remark: ovr.remark || undefined,
                margin: ovr.margin,
                is_percentage: ovr.isPercentage,
                final_amt: roundMoney(finalAmt, opt.rate.currency ?? 'USD'),
                surcharge_ids: ovr.enabledSurchargeIds,
                additional_charges: ovr.additionalCharges
                  .filter(c => c.name && c.amount)
                  .map(c => ({ item_name: c.name, amount: c.amount, currency: c.currency || null, remark: c.remark || null })),
              })
            }
          }

          // Build quotation HTML for the document upload
          const pqBodyHtml = saveRr
            ? buildQuotationHtml(inquiry, pqContainer, saveRr.options, selectedRateOptionIds, bestRateOptionId, optionOverrides, linerList, activeEmployee.name, pqComputeFinal)
            : undefined

          let created: Awaited<ReturnType<typeof apiCreateQuotation>>
          try {
            created = await apiCreateQuotation({
              inq_id: inquiry.inq_id,
              quote_date: today,
              sent_via: 'email',           // placeholder - updated to actual method in send step
              options: quotationOptions,
              acceptance_deadline: deadline,
              additional_charges: (globalAdditionalCharges ?? [])
                .filter(c => c.name && c.amount)
                .map(c => ({ item_name: c.name, amount: c.amount, currency: c.currency || null, remark: c.remark || null })),
            })
          } catch (err) {
            console.error('[Workspace] create quotation failed:', err)
            onFlash(`Could not save the quotation: ${errorText(err)}`)
            return  // keep the form open with the user's input
          }
          if (created.quote_id) {
            setLastQuotationId(created.quote_id)
            if (inquiry.inq_id != null) saveQuotationId(inquiry.inq_id, created.quote_id)

            // Generate PDF and upload document in the background (can take a few seconds);
            // the quotation itself is already saved, but tell the user if the upload fails.
            if (saveRr) {
              generateQuotationPdfBlob(inquiry, pqContainer, saveRr.options, selectedRateOptionIds, bestRateOptionId, optionOverrides, linerList, activeEmployee.name, pqComputeFinal)
                .then(pdfBlob => {
                  const fileName = `Quotation_${inquiry.id.replace(/[^a-zA-Z0-9-]/g, '_')}.pdf`
                  return apiUploadQuotationDocument(created.quote_id, pdfBlob, fileName, pqBodyHtml, { quotation_options: quotationOptions })
                })
                .then(docRes => console.log('[Workspace] Quotation document uploaded:', docRes.s3_url))
                .catch(err => {
                  console.error('[Workspace] quotation document upload failed:', err)
                  onFlash(`Quotation saved, but the PDF upload failed: ${errorText(err)}`)
                })
            }
          }
        }
        // Advance to quotation-sent - both CS and Sales go through the same Send Quote step
        onAdvanceWorkflow(inquiry.id, 'quotation-sent')
        onLogActivity({
          actor_role: activeRole,
          actor_id: activeEmployee.id,
          action: `Quotation prepared for ${inquiry.customer_name}. Ready to send.`,
          ref_type: 'inquiry',
          ref_id: inquiry.id,
          customer_name: inquiry.customer_name,
          pushed_to: 'CS',
          notes: formNote
            ? `${formNote} | Quotation:\n${quotationContent}`
            : `Quotation:\n${quotationContent}`,
        })
        onFlash(`${inquiry.id} → Quotation prepared - ready to send`, nextStepAction)
        break
      }
      case 'send-to-customer': {
        const { inquiry } = modal.sourceData
        // Update sent_via on the quotation record, then mark as sent.
        // PATCH must happen before marking sent (backend blocks PATCH once status = 'sent').
        const sendQuoteId = lastQuotationId ?? lookupQuotationId(inquiry.inq_id) ?? inquiry.quotation_id
        if (sendQuoteId) {
          const actualSentVia = sendMethod === 'email' ? 'email' : 'whatsapp'
          try {
            await apiPatchQuotation(sendQuoteId, { sent_via: actualSentVia })
            await apiMarkQuotationSent(sendQuoteId)
          } catch (err) {
            console.error('[Workspace] update/send quotation failed:', err)
            onFlash(`Could not mark the quotation as sent: ${errorText(err)}`)
            return  // keep the form open with the user's input
          }
        }

        // Email delivery endpoint not yet implemented on backend - skip apiSendQuotation call.
        // The quotation record is already marked as sent via apiMarkQuotationSent above.

        onAdvanceWorkflow(inquiry.id, 'customer-response')
        onLogActivity({
          actor_role: activeRole,
          actor_id: activeEmployee.id,
          action: sendMethod === 'email'
            ? `Quotation emailed to ${customerContactEmail}. Awaiting customer response.`
            : `Quotation sent via WhatsApp to ${customerContactPhone || 'customer'}. Awaiting customer response.`,
          ref_type: 'inquiry',
          ref_id: inquiry.id,
          customer_name: inquiry.customer_name,
          pushed_to: 'CS',
          notes: sendMethod === 'email'
            ? `Sent via Email to ${customerContactEmail}${formNote ? ` | ${formNote}` : ''}`
            : `Sent via WhatsApp to ${customerContactPhone}${formNote ? ` | ${formNote}` : ''}`,
        })
        onFlash(`${inquiry.id} → Quotation sent to ${inquiry.customer_name} via ${sendMethod === 'email' ? 'Email' : 'WhatsApp'}`, nextStepAction)
        break
      }
      case 'customer-response': {
        const { inquiry } = modal.sourceData
        const quoteId = modal.sourceData.quoteId
        if (customerDecision === 'accepted') {
          const acceptedOptions = buildAcceptedOptions(p.quotationOptions, acceptedOptionIds)
          if (!quoteId || !acceptedOptions) {
            onFlash('Choose one valid option for every quoted container before saving.')
            return
          }
          try {
            await apiRecordQuotationResponse(quoteId, { quote_id: quoteId, status: 'accepted', accepted_options: acceptedOptions })
          } catch (err) {
            console.error('[Workspace] record quotation response failed:', err)
            onFlash(`Could not record the customer's acceptance: ${errorText(err)}`)
            return  // keep the form open with the user's input
          }
        }
        if (customerDecision === 'accepted') {
          onAdvanceWorkflow(inquiry.id, 'booking-request')
          onLogActivity({
            actor_role: activeRole,
            actor_id: activeEmployee.id,
            action: `Customer ${inquiry.customer_name} accepted the quotation. Proceeding to booking.`,
            ref_type: 'inquiry',
            ref_id: inquiry.id,
            customer_name: inquiry.customer_name,
            pushed_to: 'CS',
            notes: `Customer accepted${formNote ? ` | ${formNote}` : ''}`,
          })
          onFlash(`${inquiry.id} → ${inquiry.customer_name} accepted - ready for booking request`, nextStepAction)
        } else {
          onAdvanceWorkflow(inquiry.id, 'completed')
          onLogActivity({
            actor_role: activeRole,
            actor_id: activeEmployee.id,
            action: `Customer ${inquiry.customer_name} rejected the quotation. Inquiry closed.`,
            ref_type: 'inquiry',
            ref_id: inquiry.id,
            customer_name: inquiry.customer_name,
            pushed_to: 'CS',
            notes: `Customer rejected${formNote ? ` | Reason: ${formNote}` : ''}`,
          })
          onFlash(`${inquiry.id} → ${inquiry.customer_name} rejected quotation - inquiry closed`)
        }
        break
      }
      case 'booking-request': {
        // App saves the booking first; a failure throws, so the form stays open with the error
        const bookingId = await onCreateBooking(bookingRequestPayload(p, modal))
        bookingRequestSubmit(p, modal, bookingId, nextStepAction)
        break
      }
      case 'review-booking-request': {
        const { booking: rbBkg } = modal.sourceData
        // Assign the RA number - booking moves to proc-booking step for liner confirmation
        await onMarkRaAssigned(rbBkg.id, bkRaNumber, [bkVessel, bkVoyage].filter(Boolean).join(' / ') || '', bkShippingLine)
        reviewBookingRequestSubmit(p, modal, nextStepAction)
        break
      }
      case 'attach-release-order': {
        const roBkg = (item?.sourceData?.booking ?? selectedItem?.sourceData?.booking) as Booking | undefined
        if (!roBkg) break
        try {
          await onAttachReleaseOrder(roBkg, roFields)
        } catch (err) {
          onFlash(`Could not save release order: ${errorText(err)}`)
          return  // keep the form open with the user's input
        }
        attachReleaseOrderSubmit(p, roBkg, nextStepAction)
        break
      }
      case 'confirm-liner-booking': {
        // Inline (not in actions/booking.ts) because the INTTRA path awaits the backend.
        const { booking: cbBkg } = modal.sourceData

        // --- INTTRA booking submission ---
        if (procBookingTab === 'inttra') {
          setInttraLoading(true)
          setInttraError(null)
          try {
            const payload = buildInttraPayload(inttraField)

            // Pre-submit validation gate
            const validation = await apiValidateInttraBooking(cbBkg.inq_id, payload)
            if (validation && !validation.can_submit) {
              const allIssues = [...validation.errors, ...validation.warnings]
              const errorDetail = { detail: { issues: allIssues } }
              // parseBackendErrors reads the JSON after the " - " separator
              setInttraError(`POST validate failed: 422 - ${JSON.stringify(errorDetail)}`)
              setInttraLoading(false)
              return  // keep the form open so the issues show
            }

            await apiSubmitInttraBooking(cbBkg.inq_id, payload)
            // The INTTRA submit already confirmed the booking on the backend
            await onConfirmBooking(cbBkg.id, cbBkg.vessel_name, cbBkg.voyage_number, true)
            onLogActivity({
              actor_role: activeRole,
              actor_id: activeEmployee.id,
              action: `INTTRA booking submitted for ${cbBkg.customer_name}. Carrier: ${inttraField('party_0_name')}.`,
              ref_type: 'booking',
              ref_id: cbBkg.id,
              customer_name: cbBkg.customer_name,
              pushed_to: 'CS',
              notes: `INTTRA booking via ${inttraField('leg_0_scac')}. ${inttraField('placeOfReceipt')} → ${inttraField('placeOfDelivery')}`,
            })
            onFlash(`INTTRA booking submitted - ${cbBkg.customer_name}`, nextStepAction)
          } catch (err: unknown) {
            const raw = err instanceof Error ? err.message : 'INTTRA booking submission failed'
            setInttraError(raw)
            return  // keep the form open so the error shows
          } finally {
            setInttraLoading(false)
          }
          break
        }

        // --- Manual booking confirmation ---
        if (linerBooked === 'yes') await onConfirmBooking(cbBkg.id, cbBkg.vessel_name, cbBkg.voyage_number)
        confirmLinerBookingSubmit(p, modal, nextStepAction)
        break
      }
      case 'confirm-booking': {
        const { booking } = modal.sourceData
        await onConfirmBooking(booking.id, formVessel, formVoyage)
        confirmBookingSubmit(p, modal)
        break
      }
      case 'release-booking': {
        const { booking } = modal.sourceData
        try {
          await onReleaseBooking(booking.id, formNote)
        } catch (err) {
          onFlash(`Could not record customer handoff: ${errorText(err)}`)
          return  // keep the form open with the user's input
        }
        releaseBookingSubmit(p, modal, nextStepAction)
        break
      }
      case 'record-cutoff':
        recordCutoffSubmit(p, modal, nextStepAction)
        break
      case 'request-si':
        requestSiSubmit(p, modal, nextStepAction)
        break
      case 'submit-si':
        submitSiSubmit(p, modal, nextStepAction)
        break
      case 'save-draft-bl':
        saveDraftBlSubmit(p, modal, nextStepAction)
        break
      case 'generate-si':
        generateSiSubmit(p, modal, nextStepAction)
        break
      case 'create-hbl':
        createHblSubmit(q, nextStepAction)
        break
      case 'create-bl':
        createBlSubmit(q, nextStepAction)
        break
      case 'send-pre-advice':
        sendPreAdviceSubmit(p, modal, nextStepAction)
        break
      case 'send-pre-alert':
        sendPreAlertSubmit(p, modal, nextStepAction)
        break
      case 'bl-approval':
        blApprovalSubmit(p, modal, nextStepAction)
        break
      case 'record-master-bl':
        recordMasterBlSubmit(p, modal, nextStepAction)
        break
      case 'create-house-bl':
        createHouseBlSubmit(p, modal, nextStepAction)
        break
      case 'approve-quote':
        approveQuoteSubmit(p, modal)
        break
    }
    // Close only the submitted item; the user may have opened another one meanwhile
    setActionModal(current => current === item ? null : current)

  }

  return { handleAction, handleModalSubmit }
}
