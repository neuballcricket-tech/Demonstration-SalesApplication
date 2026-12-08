import {
  WORKFLOW_STAGES, hasReceivedReleaseOrder, isSpotInquiry, daysUntil,
  type Inquiry, type Booking, type Quote, type Customer, type ActivityEntry, type ContainerLine,
  type CompletedRateRequest, type UserRole, type LinerRecord,
} from '../../../types'
import type { KycPendingClient, KycRequestRecord, SentQuotationRow, AcceptedQuotationRow, PendingConfirmationBooking } from '../../../api'
import type { WorkspaceItem } from './types'
import { quotationContainerLabel } from '../workspaceSteps/utils'

// Derives the pending work items from existing data (the body of the pendingItems useMemo in Workspace.tsx).
export function buildPendingItems({
  inquiries, bookings, pendingConfirmationBookings, linerList, quotes, customers, activityLog, kycPendingClients, kycRequests, activeRole,
  completedRateRequests, sentQuotations, acceptedQuotations, findContext,
}: {
  inquiries: Inquiry[]
  bookings: Booking[]
  pendingConfirmationBookings: PendingConfirmationBooking[]
  linerList: LinerRecord[]
  quotes: Quote[]
  customers: Customer[]
  activityLog: ActivityEntry[]
  kycPendingClients: KycPendingClient[]
  kycRequests: KycRequestRecord[]
  activeRole: UserRole
  completedRateRequests: CompletedRateRequest[]
  sentQuotations: SentQuotationRow[]
  acceptedQuotations: AcceptedQuotationRow[]
  findContext: (refId: string) => ActivityEntry | null
}) {
    const pending: WorkspaceItem[] = []
    const role = activeRole === 'Admin' ? null : activeRole

    // --- From Inquiries (by workflow_stage) ---
    // One work item per inquiry - multi-container inquiries are combined.
    for (const inq of inquiries) {
      if (inq.status === 'completed' || !inq.workflow_stage) continue
      if (!inq.inq_id) continue // skip locally-created inquiries not yet persisted to the backend
      const stage = WORKFLOW_STAGES.find(s => s.id === inq.workflow_stage)
      if (!stage) continue
      if (role && !stage.roles.includes(role)) continue
      if (inq.workflow_stage === 'completed') continue

      // Determine the next stage (simple step+1 - no KYC routing, all inquiries start at rate-check)
      const resolvedNextStage = WORKFLOW_STAGES.find(s => s.step === stage.step + 1)
      if (!resolvedNextStage) continue

      const cust = customers.find(c => c.name.toLowerCase() === inq.customer_name.toLowerCase())

      const containers: ContainerLine[] = inq.containers?.length
        ? inq.containers
        : [{
          containerType: inq.container_type ?? '20GP',
          quantity: inq.container_qty ?? 1,
          weight: inq.cargo_weight ?? '',
          commodityType: inq.commodity_type ?? 'Miscellaneous manufactured articles - furniture, toys',
          commodityName: '',
          destination: inq.destination,
          isFcl: inq.is_fcl ?? true,
          zipCode: '',
          doorAgents: [],
          freeTime: '',
        }]
      const [container] = containers
      const containerLabel = containers.map(c => `${c.quantity}x ${c.containerType}`).join(', ')
      const routeLabel = `${inq.origin} → ${container.destination || inq.destination}`

      let title: string
      let actionKind: string
      let actionLabel: string

      switch (inq.workflow_stage) {
        case 'rate-check':
          title = `Rate check: ${routeLabel} · ${containerLabel}`
          actionKind = 'check-rates'
          actionLabel = 'Check Rates (Database + Spot + INTTRA)'
          break
        case 'procurement-request':
          title = `Procurement escalation: ${routeLabel} · ${containerLabel}`
          actionKind = 'check-inttra-rates'
          actionLabel = 'Check Rates'
          break
        case 'quotation-prep':
          title = `Prepare quotation for ${inq.customer_name} · ${containerLabel}`
          actionKind = 'prepare-quotation'
          actionLabel = 'Prepare Quotation'
          break
        case 'quotation-sent': {
          // If this inquiry already appears in sentQuotations, skip - the
          // sentQuotations loop below builds a richer "customer-response" item.
          const alreadySent = sentQuotations.some(sq => sq.inq_id === inq.inq_id)
          if (alreadySent) continue
          title = `Send quotation to ${inq.customer_name}`
          actionKind = 'send-to-customer'
          actionLabel = 'Send to Customer'
          break
        }
        case 'customer-response':
          continue // customer-response items are built from GET /quotations/sent below
        case 'booking-request':
          continue // booking-request items are built from GET /quotations/accepted below
        default:
          continue
      }

      // Attach saved rate request data for quotation-prep and quotation-sent work items
      const completedRateRequest = (inq.workflow_stage === 'quotation-prep' || inq.workflow_stage === 'quotation-sent') && inq.inq_id
        ? completedRateRequests.find(rr => rr.inq_id === inq.inq_id)
        : undefined
      let rateRequest = completedRateRequest
      if (completedRateRequest) {
        // Keep only the options whose rate matches a container type on the inquiry, once per option_id
        const normalizeType = (type?: string | null) => type?.replace(/\s+/g, '').toUpperCase() ?? ''
        const inquiryTypes = new Set(
          (inq.containers?.length ? inq.containers.map(line => line.containerType) : [inq.container_type])
            .map(normalizeType).filter(Boolean),
        )
        const options = new Map<number, CompletedRateRequest['options'][number]>()
        for (const option of completedRateRequest.options) {
          if ((option.cont_id != null || inquiryTypes.has(normalizeType(option.rate?.container_type))) && !options.has(option.option_id)) {
            options.set(option.option_id, option)
          }
        }
        rateRequest = { ...completedRateRequest, options: [...options.values()] }
      }

      // Only show quotation-prep items that have a completed rate request
      // (the backend's completed-for-quoting endpoint already filters by emp_id)
      if (inq.workflow_stage === 'quotation-prep' && !rateRequest) continue

      pending.push({
        type: 'inquiry',
        refId: inq.id,
        customerName: inq.customer_name,
        title,
        subtitle: [inq.request, routeLabel, containerLabel, inq.delivery_type === 'door-to-door' ? 'Door-to-Door' : 'Port-to-Port'].filter(Boolean).join(' · '),
        urgentFlag: isSpotInquiry(inq.inquiry_text ?? ''),
        createdAt: inq.created_at,
        previousContext: findContext(inq.id),
        actionLabel,
        actionKind,
        sourceData: { inquiry: inq, nextStage: resolvedNextStage.id, container, containerIdx: 0, customer: cust, rateRequest },
        kycIncomplete: inq.kyc_completed === false,
        rfqRef: inq.rfq_ref,
      })
    }

    // --- From Sent Quotations (customer-response items) ---
    // Group flat rows by quote_id; each group becomes one work item.
    const sentByQuote = new Map<number, SentQuotationRow[]>()
    for (const row of sentQuotations) {
      if (!sentByQuote.has(row.quote_id)) sentByQuote.set(row.quote_id, [])
      sentByQuote.get(row.quote_id)!.push(row)
    }
    for (const [quoteId, rows] of sentByQuote) {
      const first = rows[0]
      // Role guard - customer-response is a CS/Sales step
      if (role && role !== 'CS' && role !== 'Sales') continue

      // Try to find the matching inquiry for extra display data
      const matchInq = inquiries.find(i => i.inq_id === first.inq_id)
      const displayId = matchInq?.id ?? `INQ-${first.inq_id}`
      const customerName = first.client_name
      const routeLabel = `${first.origin} → ${first.destination}`
      const containerLabel = (matchInq && quotationContainerLabel(matchInq)) || `${first.qty}x ${first.container_type}`

      // Build quotation options array from flat sent-quotation rows
      const sentOptions = [...new Map(rows.filter(row => row.option_id != null).map(row => [row.option_id, row])).values()]
        .map(r => ({
          quote_id: r.quote_id,
          option_id: r.option_id!,
          rate_id: r.rate_id,
          cont_id: r.cont_id,
          liner_name: r.liner_name,
          com_type: r.com_type,
          description: r.description,
          origin: r.origin,
          destination: r.destination,
          qty: r.qty,
          container_type: r.container_type,
          amt: r.amt,
          final_amt: r.final_amt,
          option_currency: r.option_currency,
          vessel: r.vessel,
          voyage: r.voyage,
          remark: r.remark,
          margin: r.margin,
          is_percentage: r.is_percentage,
          rate_type: r.rate_type,
          schedule_id: r.schedule_id,
          vessel_name: r.vessel_name,
          voyage_number: r.voyage_number,
          vessel_etd: r.vessel_etd,
          lin_id: r.lin_id,
        }))

      pending.push({
        type: 'inquiry',
        refId: displayId,
        customerName,
        title: `Awaiting response from ${customerName}`,
        subtitle: `${matchInq?.request ?? 'Freight'} · ${routeLabel} · ${containerLabel}`,
        urgentFlag: matchInq ? isSpotInquiry(matchInq.inquiry_text ?? '') : false,
        createdAt: first.quote_date,
        previousContext: findContext(displayId),
        actionLabel: 'Record Response',
        actionKind: 'customer-response',
        sourceData: {
          inquiry: matchInq ?? { id: displayId, inq_id: first.inq_id, customer_name: customerName, origin: first.origin, destination: first.destination, quotation_id: quoteId },
          quoteId,
          sentOptions,
        },
        kycIncomplete: false,
        rfqRef: matchInq?.rfq_ref,
      })
    }

    // --- From Accepted Quotations (booking-request items) ---
    // Each row from GET /quotations/accepted is one accepted quotation ready for booking.
    // Deduplicate by inq_id - backend may return multiple accepted rows per inquiry.
    const acceptedByInquiry = new Map<number, Map<number | null, AcceptedQuotationRow>>()
    for (const row of acceptedQuotations) {
      const containers = acceptedByInquiry.get(row.inq_id) ?? new Map<number | null, AcceptedQuotationRow>()
      const containerId = row.cont_id ?? null
      if (!containers.has(containerId)) containers.set(containerId, row)
      acceptedByInquiry.set(row.inq_id, containers)
    }
    if (!role || role === 'CS' || role === 'Sales') {
      for (const containers of acceptedByInquiry.values()) {
        const acceptedOptions = [...containers.values()]
        const [aq] = acceptedOptions
        const matchInq = inquiries.find(i => i.inq_id === aq.inq_id)
        const displayId = matchInq?.id ?? `INQ-${aq.inq_id}`
        const containerLabel = (matchInq && quotationContainerLabel(matchInq)) || `${aq.qty}x ${aq.container_type}`
        const routeLabel = `${aq.origin} → ${aq.destination}`

        pending.push({
          type: 'inquiry',
          refId: displayId,
          customerName: aq.client_name,
          title: `Create booking for ${aq.client_name} · ${containerLabel}`,
          subtitle: `${matchInq?.request ?? 'Freight'} · ${routeLabel} · ${containerLabel} · ${aq.delivery_type === 'DOOR_TO_DOOR' || aq.delivery_type === 'door-to-door' ? 'Door-to-Door' : 'Port-to-Port'}`,
          urgentFlag: matchInq ? isSpotInquiry(matchInq.inquiry_text ?? '') : false,
          createdAt: matchInq?.created_at ?? '',
          previousContext: findContext(displayId),
          actionLabel: 'Create Booking',
          actionKind: 'booking-request',
          sourceData: {
            inquiry: matchInq ?? { id: displayId, inq_id: aq.inq_id, cli_id: aq.cli_id, customer_name: aq.client_name, origin: aq.origin, destination: aq.destination },
            acceptedQuotation: aq,
            acceptedOptions,
          },
          kycIncomplete: matchInq?.kyc_completed === false,
          rfqRef: matchInq?.rfq_ref,
        })
      }
    }

    // The pending-confirmation endpoint controls Procurement's release-order queue.
    if (!role || role === 'Procurement') {
      const existingBookings = new Map(bookings.map(booking => [booking.booking_id, booking]))
      for (const row of pendingConfirmationBookings) {
        if (row.status !== 'request_booking_success' || row.stage !== 'booking_request') continue
        const existing = existingBookings.get(row.booking_id)
        const liner = linerList.find(item => item.lin_id === row.lin_id)
        const commodityNames = new Map(row.commodities.map(commodity => [commodity.com_id, commodity.name]))
        const containerSummary = row.containers.map(container => {
          const commodity = container.com_id == null ? undefined : commodityNames.get(container.com_id)
          return [container.qty != null ? `${container.qty}x` : '', container.container_type, commodity ? `(${commodity})` : '']
            .filter(Boolean).join(' ')
        }).filter(Boolean).join(', ')
        const bkg: Booking = {
          quote_id: '', is_urgent: false, booked_by: 0, confirmed_by: null, released_by: null,
          created_at: '', confirmed_at: null, released_at: null, procurement_notified: true, notes: '',
          ...existing,
          id: `BKG-${row.booking_id}`,
          booking_id: row.booking_id,
          inq_id: row.inq_id,
          cli_id: row.cli_id,
          lin_id: row.lin_id ?? undefined,
          customer_name: row.client_name,
          origin: row.origin,
          destination: row.destination,
          shipping_line: liner?.name ?? (row.lin_id == null ? '' : `Liner #${row.lin_id}`),
          vessel_name: row.vessel ?? '',
          voyage_number: row.voyage ?? '',
          vessel_etd: row.vessel_etd ?? undefined,
          container_type: row.containers[0]?.container_type ?? '',
          quantity: row.containers.reduce((total, container) => total + (container.qty ?? 0), 0),
          status: 'Booking Request Successful',
          release_order_attached: false,
        }
        pending.push({
          type: 'booking',
          refId: bkg.id,
          customerName: bkg.customer_name,
          title: `Attach release order - ${bkg.customer_name}`,
          subtitle: [
            `${row.origin} → ${row.destination}`,
            containerSummary,
            bkg.shipping_line || 'No liner',
            [row.vessel, row.voyage].filter(Boolean).join(' / '),
            row.inttra_reference_number ? `INTTRA ${row.inttra_reference_number}` : '',
          ].filter(Boolean).join(' · '),
          urgentFlag: false,
          createdAt: '',
          previousContext: findContext(bkg.id),
          actionLabel: 'Attach Release Order',
          actionKind: 'attach-release-order',
          sourceData: { booking: bkg },
        })
      }
    }

    // --- From Bookings (by status) ---
    for (const bkg of bookings) {
      if (bkg.status === 'Pending Liner' && (!role || role === 'Procurement')) {
        pending.push({
          type: 'booking',
          refId: bkg.id,
          customerName: bkg.customer_name,
          title: `Booking request from CS - ${bkg.customer_name}`,
          subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.origin} → ${bkg.destination} · ${bkg.shipping_line || 'Any carrier'}`,
          urgentFlag: bkg.is_urgent,
          createdAt: bkg.created_at,
          previousContext: findContext(bkg.id),
          actionLabel: 'Review & Process',
          actionKind: 'review-booking-request',
          sourceData: { booking: bkg },
        })
      }

      if (bkg.status === 'RA Assigned' && (!role || role === 'Procurement')) {
        pending.push({
          type: 'booking',
          refId: bkg.id,
          customerName: bkg.customer_name,
          title: `Confirm liner booking - ${bkg.customer_name}`,
          subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.shipping_line || 'No liner'} · RA# ${bkg.voyage_number || 'pending'}`,
          urgentFlag: bkg.is_urgent,
          createdAt: bkg.created_at,
          previousContext: findContext(bkg.id),
          actionLabel: 'Confirm Booking',
          actionKind: 'confirm-liner-booking',
          sourceData: { booking: bkg },
        })
      }

      if (bkg.status === 'Release Order Received' && bkg.released_by == null && bkg.release_order_attached && (!role || role === 'CS')) {
        pending.push({
          type: 'booking',
          refId: bkg.id,
          customerName: bkg.customer_name,
          title: `Release booking to ${bkg.customer_name}`,
          subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.vessel_name}${bkg.voyage_number ? ` / ${bkg.voyage_number}` : ''}`,
          urgentFlag: bkg.is_urgent,
          createdAt: bkg.created_at,
          previousContext: findContext(bkg.id),
          actionLabel: 'Release to Customer',
          actionKind: 'release-booking',
          sourceData: { booking: bkg },
        })
      }

      if (bkg.is_urgent && !bkg.procurement_notified && bkg.status !== 'Pending Liner' && (!role || role === 'Procurement')) {
        pending.push({
          type: 'booking',
          refId: bkg.id,
          customerName: bkg.customer_name,
          title: `Acknowledge urgent booking for ${bkg.customer_name}`,
          subtitle: `Urgent bypass - CS booked directly. ${bkg.quantity}x ${bkg.container_type} · ${bkg.shipping_line}`,
          urgentFlag: true,
          createdAt: bkg.created_at,
          previousContext: findContext(bkg.id),
          actionLabel: 'Acknowledge',
          actionKind: 'acknowledge-procurement',
          sourceData: { booking: bkg },
        })
      }
    }

    // The CS cutoff and SI builders below are dormant while the CS cutoff/SI steps are commented out in steps.ts (Admin still uses them).
    // --- From Bookings (record cutoff schedule) ---
    for (const bkg of bookings) {
      if (!hasReceivedReleaseOrder(bkg.status)) continue
      if (role && role !== 'CS') continue
      const hasCutoff = activityLog.some(a => a.ref_id === bkg.id && a.action.includes('Recorded vessel cutoff schedule'))
      if (hasCutoff) continue

      pending.push({
        type: 'booking',
        refId: bkg.id,
        customerName: bkg.customer_name,
        title: `Record vessel cutoff schedule for ${bkg.customer_name}`,
        subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.origin} → ${bkg.destination} · ${bkg.shipping_line || 'No liner'}`,
        urgentFlag: false,
        createdAt: bkg.created_at,
        previousContext: findContext(bkg.id),
        actionLabel: 'Record Cutoff',
        actionKind: 'record-cutoff',
        sourceData: { booking: bkg },
      })
    }

    // --- From Bookings (SI reminder - show all with cutoff dates, sorted by urgency) ---
    for (const bkg of bookings) {
      if (bkg.si_requested) continue
      const cutoffDate = bkg.bl_cutoff_date || bkg.si_cutoff_date
      if (!cutoffDate) continue
      if (!hasReceivedReleaseOrder(bkg.status)) continue
      if (role && role !== 'CS') continue

      const dLeft = daysUntil(cutoffDate)
      const isOvd = dLeft < 0
      const urgencyText = isOvd
        ? `OVERDUE by ${Math.abs(dLeft)} day(s)`
        : dLeft === 0 ? 'Due TODAY' : `${dLeft} day(s) left`

      pending.push({
        type: 'booking',
        refId: bkg.id,
        customerName: bkg.customer_name,
        title: `Send cutoff reminder to ${bkg.customer_name}`,
        subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.origin} → ${bkg.destination} · SI/BL cutoff: ${cutoffDate} (${urgencyText})`,
        urgentFlag: isOvd || dLeft <= 2,
        createdAt: bkg.created_at,
        previousContext: findContext(bkg.id),
        actionLabel: 'Send Reminder',
        actionKind: 'request-si',
        sourceData: { booking: bkg },
        urgencySortKey: dLeft,
      })
    }

    // Helper: build cutoff date suffix for subtitles
    const cutoffSuffix = (bkg: Booking) => {
      const parts: string[] = []
      const sibl = bkg.si_cutoff_date || bkg.bl_cutoff_date
      if (sibl) parts.push(`SI/BL: ${sibl}`)
      if (bkg.vgm_cutoff_date) parts.push(`VGM: ${bkg.vgm_cutoff_date}`)
      return parts.length ? ` · ${parts.join(' · ')}` : ''
    }

    // --- From Bookings (record SI) - parallel with reminders, Pre-Advice & Generate SI ---
    for (const bkg of bookings) {
      if (bkg.si_submitted) continue
      const hasCutoffDates = bkg.si_cutoff_date || bkg.bl_cutoff_date || bkg.vgm_cutoff_date
      if (!hasCutoffDates) continue
      if (!hasReceivedReleaseOrder(bkg.status)) continue
      if (role && role !== 'CS') continue

      pending.push({
        type: 'booking',
        refId: bkg.id,
        customerName: bkg.customer_name,
        title: `Record SI for ${bkg.customer_name}`,
        subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.origin} → ${bkg.destination}${cutoffSuffix(bkg)}`,
        urgentFlag: false,
        createdAt: bkg.created_at,
        previousContext: findContext(bkg.id),
        actionLabel: 'Record SI',
        actionKind: 'submit-si',
        sourceData: { booking: bkg },
      })
    }

    // --- Generate SI / Liner BL Instruction - parallel with reminders, Record SI & Pre-Advice ---
    for (const bkg of bookings) {
      if (bkg.liner_bl_instruction_generated) continue
      const hasCutoffDates = bkg.si_cutoff_date || bkg.bl_cutoff_date || bkg.vgm_cutoff_date
      if (!hasCutoffDates) continue
      if (!hasReceivedReleaseOrder(bkg.status)) continue
      if (role && role !== 'CS') continue

      pending.push({
        type: 'booking',
        refId: bkg.id,
        customerName: bkg.customer_name,
        title: `Generate SI / Liner BL Instruction for ${bkg.customer_name}`,
        subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.origin} → ${bkg.destination}${cutoffSuffix(bkg)}`,
        urgentFlag: false,
        createdAt: bkg.created_at,
        previousContext: findContext(bkg.id),
        actionLabel: 'Generate SI',
        actionKind: 'generate-si',
        sourceData: { booking: bkg },
      })
    }

    // --- Step 11: Vessel Schedule - CS confirms vessel details for BL processing ---
    for (const bkg of bookings) {
      if (!bkg.liner_bl_instruction_generated) continue
      if (bkg.bl_vessel_confirmed) continue
      if (!hasReceivedReleaseOrder(bkg.status)) continue
      if (role && role !== 'CS') continue

      pending.push({
        type: 'booking',
        refId: bkg.id,
        customerName: bkg.customer_name,
        title: `Confirm vessel schedule for ${bkg.customer_name}`,
        subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.origin} → ${bkg.destination} · ${bkg.shipping_line || 'No liner'}${cutoffSuffix(bkg)}`,
        urgentFlag: false,
        createdAt: bkg.created_at,
        previousContext: findContext(bkg.id),
        actionLabel: 'Vessel Schedule',
        actionKind: 'save-vessel-schedule',
        sourceData: { booking: bkg },
      })
    }

    // --- Step 12: Vessel Booking - CS creates Gensoft booking ---
    for (const bkg of bookings) {
      if (!bkg.bl_vessel_confirmed) continue
      if (bkg.bl_booking_created) continue
      if (!hasReceivedReleaseOrder(bkg.status)) continue
      if (role && role !== 'CS') continue

      pending.push({
        type: 'booking',
        refId: bkg.id,
        customerName: bkg.customer_name,
        title: `Create vessel booking for ${bkg.customer_name}`,
        subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.origin} → ${bkg.destination} · ${bkg.shipping_line || 'No liner'}${cutoffSuffix(bkg)}`,
        urgentFlag: false,
        createdAt: bkg.created_at,
        previousContext: findContext(bkg.id),
        actionLabel: 'Create Booking',
        actionKind: 'create-vessel-booking',
        sourceData: { booking: bkg },
      })
    }

    // --- Step 13: Draft BL - CS records job reference number ---
    for (const bkg of bookings) {
      if (!bkg.bl_booking_created) continue
      if (bkg.draft_bl_sent) continue
      if (!hasReceivedReleaseOrder(bkg.status)) continue
      if (role && role !== 'CS') continue

      pending.push({
        type: 'booking',
        refId: bkg.id,
        customerName: bkg.customer_name,
        title: `Save Draft BL for ${bkg.customer_name}`,
        subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.origin} → ${bkg.destination} · ${bkg.shipping_line || 'No liner'}${cutoffSuffix(bkg)}`,
        urgentFlag: false,
        createdAt: bkg.created_at,
        previousContext: findContext(bkg.id),
        actionLabel: 'Save Draft BL',
        actionKind: 'save-draft-bl',
        sourceData: { booking: bkg },
      })
    }

    // --- Step 14: Create HBL (after Draft BL saved, until HBL created) ---
    for (const bkg of bookings) {
      if (!bkg.draft_bl_sent) continue
      if (bkg.house_bl_created) continue
      if (!hasReceivedReleaseOrder(bkg.status)) continue
      if (role && role !== 'CS') continue

      pending.push({
        type: 'booking',
        refId: bkg.id,
        customerName: bkg.customer_name,
        title: `Create House BL for ${bkg.customer_name}`,
        subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.origin} → ${bkg.destination}${cutoffSuffix(bkg)}`,
        urgentFlag: false,
        createdAt: bkg.created_at,
        previousContext: findContext(bkg.id),
        actionLabel: 'Create HBL',
        actionKind: 'create-hbl',
        sourceData: { booking: bkg },
      })
    }

    // --- Step 15: Create MBL (after Draft BL saved, until MBL recorded) ---
    for (const bkg of bookings) {
      if (!bkg.draft_bl_sent) continue
      if (bkg.master_bl_recorded) continue
      if (!hasReceivedReleaseOrder(bkg.status)) continue
      if (role && role !== 'CS') continue

      pending.push({
        type: 'booking',
        refId: bkg.id,
        customerName: bkg.customer_name,
        title: `Create Master BL for ${bkg.customer_name}`,
        subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.origin} → ${bkg.destination}${cutoffSuffix(bkg)}`,
        urgentFlag: false,
        createdAt: bkg.created_at,
        previousContext: findContext(bkg.id),
        actionLabel: 'Create MBL',
        actionKind: 'create-bl',
        sourceData: { booking: bkg },
      })
    }

    // --- Pre-Advice (door-to-door / port-to-door only) - parallel with reminders, Record SI & Generate SI ---
    for (const bkg of bookings) {
      if (bkg.delivery_type !== 'door-to-door' && bkg.delivery_type !== 'port-to-door') continue
      if (bkg.pre_advice_sent) continue
      const hasCutoffDates = bkg.si_cutoff_date || bkg.bl_cutoff_date || bkg.vgm_cutoff_date
      if (!hasCutoffDates) continue
      if (!hasReceivedReleaseOrder(bkg.status)) continue
      if (role && role !== 'CS') continue

      const blCutoff = bkg.bl_cutoff_date || bkg.si_cutoff_date
      const urgencyText = blCutoff ? (() => {
        const dl = daysUntil(blCutoff)
        return dl < 0 ? `OVERDUE by ${Math.abs(dl)} day(s)` : dl === 0 ? 'Due TODAY' : `${dl} day(s) to BL cutoff`
      })() : ''

      pending.push({
        type: 'booking',
        refId: bkg.id,
        customerName: bkg.customer_name,
        title: `Send Pre-Advice to door agent for ${bkg.customer_name}`,
        subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.origin} → ${bkg.destination}${blCutoff ? ` · BL cutoff: ${blCutoff} (${urgencyText})` : ''}`,
        urgentFlag: blCutoff ? daysUntil(blCutoff) <= 1 : false,
        createdAt: bkg.created_at,
        previousContext: findContext(bkg.id),
        actionLabel: 'Send Pre-Advice',
        actionKind: 'send-pre-advice',
        sourceData: { booking: bkg },
      })
    }

    // --- Pre-Alert (bookings that completed pre-advice) ---
    for (const bkg of bookings) {
      if (!bkg.pre_advice_sent) continue
      if (bkg.pre_alert_sent) continue
      if (role && role !== 'CS') continue
      pending.push({
        type: 'booking',
        refId: bkg.id,
        customerName: bkg.customer_name,
        title: `Send Pre-Alert for ${bkg.customer_name}`,
        subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.origin} → ${bkg.destination}`,
        urgentFlag: bkg.is_urgent,
        createdAt: bkg.created_at,
        previousContext: findContext(bkg.id),
        actionLabel: 'Send Pre-Alert',
        actionKind: 'send-pre-alert',
        sourceData: { booking: bkg },
      })
    }

    // --- BL Approval (port-to-port: after Liner BL Instruction generated; door-to-door: after House BL sent) ---
    for (const bkg of bookings) {
      const isDtd = bkg.delivery_type === 'door-to-door'
      if (isDtd) {
        if (!bkg.house_bl_created) continue
      } else {
        if (!bkg.liner_bl_instruction_generated) continue
      }
      if (bkg.bl_status && bkg.bl_status !== 'pending') continue
      if (!hasReceivedReleaseOrder(bkg.status)) continue
      if (role && role !== 'CS') continue

      const blLabel = isDtd ? 'House BL' : 'Master BL'
      pending.push({
        type: 'booking',
        refId: bkg.id,
        customerName: bkg.customer_name,
        title: `Record ${blLabel} approval from ${bkg.customer_name}`,
        subtitle: `${bkg.quantity}x ${bkg.container_type} · ${bkg.origin} → ${bkg.destination}${cutoffSuffix(bkg)}`,
        urgentFlag: false,
        createdAt: bkg.created_at,
        previousContext: findContext(bkg.id),
        actionLabel: 'Record Response',
        actionKind: 'bl-approval',
        sourceData: { booking: bkg },
      })
    }

    // --- From Quotes (by status) ---
    for (const q of quotes) {
      if (q.status === 'Awaiting Approval' && (!role || role === 'Finance')) {
        pending.push({
          type: 'quote',
          refId: q.id,
          customerName: q.customer_name,
          title: `Approve quotation for ${q.customer_name}`,
          subtitle: `${q.origin} → ${q.destination} · Margin ${q.margin_pct}%${q.approval_reason ? ` · ${q.approval_reason}` : ''}`,
          urgentFlag: false,
          createdAt: q.created_at,
          previousContext: findContext(q.id),
          actionLabel: 'Approve / Reject',
          actionKind: 'approve-quote',
          sourceData: { quote: q },
        })
      }
    }

    // --- From KYC Pending Queue (GET /kyc/kyc-requests/pending) ---
    // CS and Sales see clients awaiting KYC initiation regardless of inquiry workflow stage.
    // Exclude clients that already have a KYC request beyond kyc_uninitiated
    // (i.e. kyc_pending, documents_submitted, or kyc_completed).
    if (!role || role === 'CS' || role === 'Sales') {
      const advancedKycCliIds = new Set(
        kycRequests
          .filter(r => r.kyc_stage && r.kyc_stage !== 'kyc_uninitiated')
          .map(r => r.cli_id)
      )
      const seenCliIds = new Set<number>()
      for (const client of kycPendingClients) {
        if (seenCliIds.has(client.cli_id)) continue
        if (advancedKycCliIds.has(client.cli_id)) continue
        seenCliIds.add(client.cli_id)
        pending.push({
          type: 'inquiry',
          refId: `KYC-${client.cli_id}`,
          customerName: client.name,
          title: `Initiate KYC for ${client.name}`,
          subtitle: [client.addr_city, client.addr_country].filter(Boolean).join(', ') || 'No address on file',
          urgentFlag: false,
          createdAt: '',
          previousContext: null,
          actionLabel: 'Check Documents',
          actionKind: 'send-kyc',
          sourceData: { kycClient: client },
        })
      }
    }

    // --- From KYC Requests (GET /kyc/kyc-requests/requests) ---
    // Finance and Admin see submitted KYC requests awaiting review (kyc_pending stage)
    if (!role || role === 'Finance') {
      for (const req of kycRequests) {
        if (req.kyc_stage !== 'kyc_pending' && req.kyc_stage !== 'documents_submitted') continue
        const docsSubmitted = req.docs
          ? Object.values(req.docs).filter(v => v === 'true').length
          : 0
        const totalDocs = req.docs ? Object.keys(req.docs).length : 0
        pending.push({
          type: 'inquiry',
          // The backend sends kyc_id null for now: fall back to the client, so items stay distinct
          refId: req.kyc_id != null ? `KYC-REQ-${req.kyc_id}` : `KYC-CLI-${req.cli_id}`,
          customerName: req.name ?? `Client #${req.cli_id}`,
          title: `Verify KYC for ${req.name ?? `Client #${req.cli_id}`}`,
          subtitle: `${docsSubmitted}/${totalDocs} documents submitted · ${req.cli_type ?? 'Unknown type'} · ${req.currency ?? ''}`.trim().replace(/\s·\s$/, ''),
          urgentFlag: false,
          createdAt: req.document_submission_deadline ?? '',
          previousContext: null,
          actionLabel: 'Review KYC',
          actionKind: 'verify-kyc',
          sourceData: { kycRequest: req },
        })
      }
    }

    // --- Final deduplication pass ---
    // Key = refId + actionKind + containerIdx (for multi-container inquiry items).
    // This catches any remaining duplicates regardless of source.
    const seen = new Set<string>()
    const deduped: WorkspaceItem[] = []
    for (const item of pending) {
      const ci = item.sourceData?.containerIdx ?? ''
      const key = `${item.refId}|${item.actionKind}|${ci}`
      if (seen.has(key)) continue
      seen.add(key)
      deduped.push(item)
    }

    // Sort: urgent first, then by urgencySortKey (lower = more urgent), then newest first
    deduped.sort((a, b) => {
      if (a.urgentFlag !== b.urgentFlag) return a.urgentFlag ? -1 : 1
      // If both have urgencySortKey, sort by it (lower = more urgent)
      const aKey = a.urgencySortKey ?? Infinity
      const bKey = b.urgencySortKey ?? Infinity
      if (aKey !== bKey) return aKey - bKey
      if (!a.createdAt && b.createdAt) return 1
      if (a.createdAt && !b.createdAt) return -1
      return b.createdAt.localeCompare(a.createdAt)
    })

    return { pendingItems: deduped }
}
