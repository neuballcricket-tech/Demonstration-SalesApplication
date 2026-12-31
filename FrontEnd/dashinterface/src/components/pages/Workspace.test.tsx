import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RoleContext, type RoleContextValue } from '../../RoleContext'
import type { KycRequestRecord } from '../../api'
import Workspace from './Workspace'

vi.mock('html2pdf.js', () => ({ default: vi.fn() }))

const api = vi.hoisted(() => ({ apiUpdateKycStage: vi.fn() }))
vi.mock('../../api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api')>()),
  apiUpdateKycStage: api.apiUpdateKycStage,
}))

const kycRequest: KycRequestRecord = {
  kyc_id: 9, cli_id: 24, name: 'TEST-AUDIT-FIX Client (delete me)', kyc_stage: 'kyc_pending', cli_type: 'Shipper', currency: 'USD',
  docs: { br_form: 'true', vat_certificate: 'true', svat_certificate: 'false', tin_certificate: 'true', form20: 'false' },
}

const role = {
  activeEmployee: { id: 2, name: 'fin-test', role: 'Finance' },
  activeRole: 'Finance',
  hasPermission: () => true,
  canAccessPage: () => true,
} as unknown as RoleContextValue

const CALLBACKS = [
  'onGoTo', 'onAdvanceWorkflow', 'onConfirmBooking', 'onMarkRaAssigned', 'onRevertBookingRequest', 'onAttachReleaseOrder', 'onReleaseBooking', 'onAcknowledgeProcurement', 'onCreateBooking', 'onSetBookingSiCutoff', 'onSetBookingBlCutoff', 'onSetBookingVgmCutoff', 'onSetBookingFilingCutoff', 'onMarkSiRequested', 'onMarkSiSubmitted', 'onAddVesselSchedule', 'onMarkBlVesselConfirmed', 'onMarkBlBookingCreated', 'onMarkDraftBlSent', 'onMarkLinerBlGenerated', 'onMarkPreAdviceSent', 'onMarkPreAlertSent', 'onSetBlStatus', 'onRecordMasterBl', 'onCreateHouseBl', 'onSetQuoteStatus', 'onUpdateCustomerKyc', 'onAutoAdvanceForCustomer', 'onLogActivity', 'onFlash', 'onStartRateCheck', 'onSetKycPendingClients', 'onSetKycRequests', 'onRefreshKycRequests', 'onRefreshWorkspaceData',
] as const

function renderWorkspace(over: Record<string, unknown> = {}, roleValue: RoleContextValue = role) {
  const fns = Object.fromEntries(CALLBACKS.map(k => [k, vi.fn()])) as Record<(typeof CALLBACKS)[number], ReturnType<typeof vi.fn>>
  const props = {
    ...fns,
    inquiries: [], bookings: [], quotes: [], customers: [], clientList: [], activityLog: [], vesselSchedules: [],
    kycPendingClients: [], kycRequests: [kycRequest],
    completedRateRequests: [], unsentQuotations: [], sentQuotations: [], acceptedQuotations: [], linerList: [],
    pendingConfirmationBookings: [], pendingConfirmationLoading: false, pendingConfirmationError: null,
    onRefreshPendingConfirmation: vi.fn().mockResolvedValue(undefined),
    ...over,
  } as unknown as ComponentProps<typeof Workspace>
  const ui = (p: ComponentProps<typeof Workspace>) => <RoleContext.Provider value={roleValue}><Workspace {...p} /></RoleContext.Provider>
  const { rerender } = render(ui(props))
  return {
    onFlash: fns.onFlash, user: userEvent.setup(),
    rerender: (next: Record<string, unknown>) => rerender(ui({ ...props, ...next } as ComponentProps<typeof Workspace>)),
  }
}

const deferred = () => {
  let resolve!: (v: unknown) => void
  let reject!: (e: unknown) => void
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

describe('Workspace', () => {
  beforeEach(() => {
    api.apiUpdateKycStage.mockReset()
  })

  it('list items are buttons that open the step with Enter or Space', async () => {
    const { user } = renderWorkspace()
    const row = screen.getByRole('button', { name: /^TEST-AUDIT-FIX Client \(delete me\)/ })
    expect(row.tagName).toBe('BUTTON')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    row.focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('dialog', { name: 'Review KYC' })).toBeInTheDocument()
    expect(row).toHaveAttribute('aria-current', 'true')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    row.focus()
    await user.keyboard(' ')
    expect(await screen.findByRole('dialog', { name: 'Review KYC' })).toBeInTheDocument()
  })

  it('a user who may not approve KYC opens the review read-only', async () => {
    const viewOnly = { ...role, hasPermission: (a: string) => a !== 'kyc:verify' } as unknown as RoleContextValue
    const { user } = renderWorkspace({}, viewOnly)
    await user.click(screen.getByRole('button', { name: /^TEST-AUDIT-FIX Client/ }))
    await screen.findByRole('dialog', { name: 'Review KYC' })
    expect(screen.getByText('Only the Finance Head or Finance Manager can approve or return KYC.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Verify & Push/ })).not.toBeInTheDocument()
  })

  it('a double click or repeated Enter on submit sends one request, and the modal stays open until it settles', async () => {
    const req = deferred()
    api.apiUpdateKycStage.mockReturnValue(req.promise)
    const { onFlash, user } = renderWorkspace()
    await user.click(screen.getByRole('button', { name: /^TEST-AUDIT-FIX Client/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Review KYC' })
    const submit = screen.getByRole('button', { name: /Verify & Push/ })
    await user.dblClick(submit)
    submit.focus()
    await user.keyboard('{Enter}{Enter}')
    expect(api.apiUpdateKycStage).toHaveBeenCalledTimes(1)
    expect(api.apiUpdateKycStage).toHaveBeenCalledWith(24, 'kyc_completed')
    // Not dismissable while the request is in flight
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    await user.keyboard('{Escape}')
    expect(dialog).toBeInTheDocument()
    req.resolve({})
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(onFlash).toHaveBeenCalledWith('KYC verified for TEST-AUDIT-FIX Client (delete me)', undefined)
  })

  it('opens on the first step with work other than KYC', () => {
    const csRole = { ...role, activeEmployee: { id: 3, name: 'cs-test', role: 'CS' }, activeRole: 'CS' } as unknown as RoleContextValue
    const inquiry = {
      id: 'INQ-1', inq_id: 1, customer_name: 'TEST-AUDIT-FIX Client (delete me)', origin: 'LKCMB', destination: 'NLRTM',
      request: 'FCL', status: 'open', workflow_stage: 'rate-check', created_at: '2026-12-01', container_type: '20GP', container_qty: 1,
    }
    const kycClient = { cli_id: 31, name: 'TEST-AUDIT-FIX KYC (delete me)', addr_city: null, addr_country: null }
    renderWorkspace({ inquiries: [inquiry], kycPendingClients: [kycClient], kycRequests: [] }, csRole)
    const steps = screen.getByRole('navigation', { name: 'Workflow steps' })
    expect(steps.querySelector('[aria-current="step"]')).toHaveTextContent('Rates')
  })

  it('opens on the step in the address, reports each step the user picks, and follows the address when it changes', async () => {
    const csRole = { ...role, activeEmployee: { id: 3, name: 'cs-test', role: 'CS' }, activeRole: 'CS' } as unknown as RoleContextValue
    const inquiry = {
      id: 'INQ-1', inq_id: 1, customer_name: 'TEST-AUDIT-FIX Client (delete me)', origin: 'LKCMB', destination: 'NLRTM',
      request: 'FCL', status: 'open', workflow_stage: 'rate-check', created_at: '2026-12-01', container_type: '20GP', container_qty: 1,
    }
    const onStepChange = vi.fn()
    const props = { inquiries: [inquiry], kycRequests: [], onStepChange }
    const { user, rerender } = renderWorkspace({ ...props, addressStep: 'cs-prep-quote' }, csRole)
    const steps = screen.getByRole('navigation', { name: 'Workflow steps' })
    expect(steps.querySelector('[aria-current="step"]')).toHaveTextContent('Prepare Quotation')
    expect(onStepChange.mock.calls).toEqual([['cs-prep-quote']])

    await user.click(within(steps).getByRole('button', { name: /Send Quote/ }))
    expect(steps.querySelector('[aria-current="step"]')).toHaveTextContent('Send Quote')
    expect(onStepChange).toHaveBeenLastCalledWith('cs-send-quote')

    rerender({ ...props, addressStep: 'cs-send-quote' }) // App puts the pick in the address
    expect(steps.querySelector('[aria-current="step"]')).toHaveTextContent('Send Quote')
    rerender({ ...props, addressStep: undefined }) // Back to an address without a step
    expect(steps.querySelector('[aria-current="step"]')).toHaveTextContent('Rates')
  })

  it('asks App to reload its lists when an inquiry reaches or leaves the quotation steps, not on the first render', () => {
    const csRole = { ...role, activeEmployee: { id: 3, name: 'cs-test', role: 'CS' }, activeRole: 'CS' } as unknown as RoleContextValue
    const inquiry = (workflow_stage: string) => ({
      id: 'INQ-1', inq_id: 1, customer_name: 'TEST-AUDIT-FIX Client (delete me)', origin: 'LKCMB', destination: 'NLRTM',
      request: 'FCL', status: 'open', workflow_stage, created_at: '2026-12-01', container_type: '20GP', container_qty: 1,
    })
    const onRefreshWorkspaceData = vi.fn()
    const props = (stage: string) => ({
      ...Object.fromEntries(CALLBACKS.map(k => [k, vi.fn()])), onRefreshWorkspaceData,
      inquiries: [inquiry(stage)], bookings: [], quotes: [], customers: [], clientList: [], activityLog: [], vesselSchedules: [],
      kycPendingClients: [], kycRequests: [], completedRateRequests: [], unsentQuotations: [], sentQuotations: [], acceptedQuotations: [], linerList: [],
    }) as unknown as ComponentProps<typeof Workspace>
    const wrap = (stage: string) => <RoleContext.Provider value={csRole}><Workspace {...props(stage)} /></RoleContext.Provider>
    const { rerender } = render(wrap('rate-check'))
    expect(onRefreshWorkspaceData).not.toHaveBeenCalled()
    rerender(wrap('quotation-prep'))
    expect(onRefreshWorkspaceData).toHaveBeenCalledTimes(1)
    rerender(wrap('quotation-sent'))
    expect(onRefreshWorkspaceData).toHaveBeenCalledTimes(1)
    rerender(wrap('customer-response'))
    expect(onRefreshWorkspaceData).toHaveBeenCalledTimes(2)
  })

  it('a booking save that throws keeps the inline form open and shows the error', async () => {
    const procurement = { ...role, activeEmployee: { id: 5, name: 'proc-test', role: 'Procurement' }, activeRole: 'Procurement' } as unknown as RoleContextValue
    const raBooking = {
      id: 'BKG-5', booking_id: 5, inq_id: 40, quote_id: '', customer_name: 'TEST-AUDIT-FIX Booking (delete me)', origin: 'LKCMB', destination: 'DEHAM',
      shipping_line: 'MSC', vessel_name: 'V1', voyage_number: 'RA1', container_type: "20'GP", quantity: 1, status: 'RA Assigned',
      is_urgent: false, booked_by: 7, confirmed_by: null, released_by: null, created_at: '', confirmed_at: null, released_at: null,
      procurement_notified: true, notes: '',
    }
    const onConfirmBooking = vi.fn().mockRejectedValue(new Error('Booking has not been saved'))
    const { onFlash, user } = renderWorkspace({ bookings: [raBooking], kycRequests: [], onConfirmBooking }, procurement)
    await user.click(screen.getByRole('button', { name: /^TEST-AUDIT-FIX Booking/ }))
    await user.click(await screen.findByRole('button', { name: 'Yes, booked' }))
    await user.click(screen.getByRole('button', { name: 'Confirm Liner Booking' }))
    // Flagged as an error, so App shows it in red until dismissed rather than as a passing info message
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Booking has not been saved', undefined, true))
    expect(onConfirmBooking).toHaveBeenCalledWith('BKG-5', 'V1', 'RA1')
    expect(screen.getByRole('button', { name: 'Confirm Liner Booking' })).toBeEnabled()
  })

  it('a failed submit keeps the modal open and dismissable again', async () => {
    const req = deferred()
    api.apiUpdateKycStage.mockReturnValue(req.promise)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { onFlash, user } = renderWorkspace()
    await user.click(screen.getByRole('button', { name: /^TEST-AUDIT-FIX Client/ }))
    await screen.findByRole('dialog', { name: 'Review KYC' })
    await user.click(screen.getByRole('button', { name: /Verify & Push/ }))
    req.reject(new Error('Failed to fetch'))
    expect(await screen.findByRole('button', { name: 'Close' })).toBeInTheDocument()
    expect(onFlash).toHaveBeenCalledWith(expect.stringContaining('Could not verify KYC'))
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.apiUpdateKycStage).toHaveBeenCalledTimes(1)
    expect(consoleError).toHaveBeenCalledWith('[Workspace] update KYC stage failed:', expect.any(Error))
    consoleError.mockRestore()
  })

  it('CS has no cutoff or SI steps any more: the ribbon ends at Release Order', () => {
    const csRole = { ...role, activeEmployee: { id: 3, name: 'cs-test', role: 'CS' }, activeRole: 'CS' } as unknown as RoleContextValue
    renderWorkspace({ kycRequests: [] }, csRole)
    const steps = screen.getByRole('navigation', { name: 'Workflow steps' })
    const labels = within(steps).getAllByRole('button').map(b => b.textContent ?? '')
    expect(labels.at(-1)).toMatch(/Release Order/)
    for (const gone of ['Cut Offs', 'Cut Off Reminders', 'Record SI', 'Generate SI']) {
      expect(labels.some(l => l.includes(gone))).toBe(false)
    }
  })

  describe('the Release Order queue (pending-confirmation)', () => {
    const procurement = { ...role, activeEmployee: { id: 5, name: 'proc-test', role: 'Procurement' }, activeRole: 'Procurement' } as unknown as RoleContextValue
    const queueRow = {
      booking_id: 7, inq_id: 40, cli_id: 3, client_name: 'TEST-AUDIT-FIX Queue (delete me)', lin_id: null,
      origin: 'LKCMB', destination: 'DEHAM', vessel: 'MSC GULSUN', voyage: 'FA248W', vessel_etd: null,
      status: 'request_booking_success', stage: 'booking_request', inttra_reference_number: null,
      containers: [{ cont_id: 1, inq_id: 40, com_id: null, container_type: '20GP', qty: 1, destination: 'DEHAM', zip_code: null, is_fully_loaded: null, free_time: null, temperature: null, address: null }],
      commodities: [],
    }

    it('loads the queue for Procurement and Admin when the Workspace opens, not for CS', () => {
      for (const [activeRole, calls] of [['Procurement', 1], ['Admin', 1], ['CS', 0]] as const) {
        const onRefreshPendingConfirmation = vi.fn().mockResolvedValue(undefined)
        const value = { ...role, activeRole } as unknown as RoleContextValue
        renderWorkspace({ kycRequests: [], onRefreshPendingConfirmation }, value)
        expect(onRefreshPendingConfirmation).toHaveBeenCalledTimes(calls)
        cleanup()
      }
    })

    it('lists the queue rows on the Release Order step and reloads the queue when the step is clicked', async () => {
      const onRefreshPendingConfirmation = vi.fn().mockResolvedValue(undefined)
      const { user } = renderWorkspace({ kycRequests: [], pendingConfirmationBookings: [queueRow], onRefreshPendingConfirmation }, procurement)
      const steps = screen.getByRole('navigation', { name: 'Workflow steps' })
      expect(steps.querySelector('[aria-current="step"]')).toHaveTextContent('Release Order')
      expect(screen.getByRole('button', { name: /^TEST-AUDIT-FIX Queue \(delete me\)/ })).toBeInTheDocument()
      onRefreshPendingConfirmation.mockClear()
      await user.click(within(steps).getByRole('button', { name: /Booking Request/ }))
      expect(onRefreshPendingConfirmation).not.toHaveBeenCalled()
      await user.click(within(steps).getByRole('button', { name: /Release Order/ }))
      expect(onRefreshPendingConfirmation).toHaveBeenCalledTimes(1)
    })

    it('shows the loading state, and a load error with Retry, only on the Release Order step', async () => {
      const onRefreshPendingConfirmation = vi.fn().mockResolvedValue(undefined)
      const { user, rerender } = renderWorkspace({ kycRequests: [], addressStep: 'proc-release', pendingConfirmationLoading: true, onRefreshPendingConfirmation }, procurement)
      expect(screen.getByRole('status')).toHaveTextContent('Loading pending release orders…')
      expect(screen.queryByText('Nothing in this step right now.')).not.toBeInTheDocument()

      rerender({ kycRequests: [], addressStep: 'proc-release', pendingConfirmationLoading: false, pendingConfirmationError: 'Server error (500)', onRefreshPendingConfirmation })
      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent('Server error (500)')
      onRefreshPendingConfirmation.mockClear()
      await user.click(within(alert).getByRole('button', { name: 'Retry' }))
      expect(onRefreshPendingConfirmation).toHaveBeenCalledTimes(1)

      rerender({ kycRequests: [], addressStep: 'proc-booking', pendingConfirmationError: 'Server error (500)', onRefreshPendingConfirmation })
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.getByText('Nothing in this step right now.')).toBeInTheDocument()
    })
  })
})
