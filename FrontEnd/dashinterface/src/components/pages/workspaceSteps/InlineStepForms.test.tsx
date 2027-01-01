import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Booking, ReleaseOrderFields } from '../../../types'
import InlineStepForms, { type InlineStepFormsProps } from './InlineStepForms'
import { INTTRA_CLS_COMPANY } from './inttraForm'
import type { WorkspaceItem } from './types'

vi.mock('html2pdf.js', () => ({ default: vi.fn() }))

const item: WorkspaceItem = {
  type: 'inquiry',
  refId: '33',
  customerName: 'TEST-AUDIT-FIX (delete me)',
  title: 'Record customer response',
  subtitle: '',
  urgentFlag: false,
  createdAt: '',
  previousContext: null,
  actionLabel: 'Record Response',
  actionKind: 'customer-response',
  sourceData: {},
}

// The customer-response branch reads only these props; the rest are irrelevant to it.
const renderResponse = (customerDecision: 'accepted' | 'rejected') =>
  render(
    <InlineStepForms
      {...({
        selectedItem: item,
        actionModal: item,
        customerDecision,
        setCustomerDecision: () => {},
        quotationOptions: [],
        quotationOptionsLoading: false,
        acceptedOptionIds: {},
        setAcceptedOptionIds: () => {},
        formNote: '',
        setFormNote: () => {},
        handleModalSubmit: () => {},
        handleAction: () => {},
      } as unknown as InlineStepFormsProps)}
    />,
  )

describe('InlineStepForms customer-response decision toggles', () => {
  it('shows a selected Accepted toggle in the success colour', () => {
    renderResponse('accepted')
    const accepted = screen.getByRole('button', { name: 'Accepted' })
    const rejected = screen.getByRole('button', { name: 'Rejected' })
    expect(accepted).toHaveAttribute('aria-pressed', 'true')
    expect(accepted).toHaveClass('bg-success', 'border-success', 'text-white')
    expect(rejected).toHaveAttribute('aria-pressed', 'false')
    expect(rejected).not.toHaveClass('bg-danger')
    expect(rejected).not.toHaveClass('bg-primary')
  })

  it('shows a selected Rejected toggle in the danger colour', () => {
    renderResponse('rejected')
    const accepted = screen.getByRole('button', { name: 'Accepted' })
    const rejected = screen.getByRole('button', { name: 'Rejected' })
    expect(rejected).toHaveAttribute('aria-pressed', 'true')
    expect(rejected).toHaveClass('bg-danger', 'border-danger', 'text-white')
    expect(accepted).toHaveAttribute('aria-pressed', 'false')
    expect(accepted).not.toHaveClass('bg-success')
    expect(accepted).not.toHaveClass('bg-primary')
  })
})

// ── Part 2a (booking steps) ─────────────────────────────────────────────────
// These steps have no items in the browser while GET /booking-requests returns 405,
// so their controls are checked here with a minimal booking.

const ro: ReleaseOrderFields = {
  reference_nbr: 'EBKG-TEST-1',
  pickup_empty_date: '2026-12-01',
  validity_expiration_date: '2026-12-10',
  pickup_depot: 'Test Depot',
  pickup_depot_address: '',
  cargo_description: 'Coconut Milk',
  cargo_weight: '16000',
  cut_off_date: '2026-12-05',
  etd: '2026-12-06',
  eta: '2026-12-20',
}

const booking = (over: Partial<Booking> = {}): Booking => ({
  id: 'BKG-TEST', quote_id: '', customer_name: 'TEST-AUDIT-FIX (delete me)', origin: 'Colombo', destination: 'Hamburg',
  shipping_line: 'Maersk', vessel_name: 'TEST VESSEL', voyage_number: 'V001', container_type: '40HC', quantity: 2,
  status: 'Released', is_urgent: false, booked_by: 1, confirmed_by: null, released_by: null, created_at: '',
  confirmed_at: null, released_at: null, procurement_notified: false, notes: '',
  ...over,
} as Booking)

const renderStep = (actionKind: string, bkg: Booking, props: Partial<InlineStepFormsProps>) => {
  const stepItem: WorkspaceItem = { ...item, type: 'booking', refId: bkg.id, actionKind, sourceData: { booking: bkg } }
  return render(
    <InlineStepForms
      {...({
        selectedItem: stepItem,
        actionModal: stepItem,
        formNote: '',
        setFormNote: () => {},
        handleModalSubmit: () => {},
        handleAction: () => {},
        activeEmployee: { id: 1, name: 'Tester' },
        linerList: [],
        sendMethod: 'email',
        setSendMethod: () => {},
        emailConfirmed: false,
        setEmailConfirmed: () => {},
        waConfirmed: false,
        setWaConfirmed: () => {},
        customerContactEmail: '',
        setCustomerContactEmail: () => {},
        customerContactPhone: '',
        setCustomerContactPhone: () => {},
        roRefCollapsed: false,
        setRoRefCollapsed: () => {},
        ...props,
      } as unknown as InlineStepFormsProps)}
    />,
  )
}

const fileInput = (container: HTMLElement) => container.querySelector('input[type="file"]') as HTMLInputElement

describe('InlineStepForms record-cutoff', () => {
  const cutoffProps = (over: Partial<InlineStepFormsProps> = {}): Partial<InlineStepFormsProps> => ({
    cutoffLiner: '', setCutoffLiner: () => {},
    cutoffMode: 'paste', setCutoffMode: () => {},
    cutoffContent: '', setCutoffContent: () => {},
    cutoffFileName: '', setCutoffFileName: () => {},
    cutoffNotes: '', setCutoffNotes: () => {},
    cutoffSiDate: '', setCutoffSiDate: () => {},
    setCutoffBlDate: () => {},
    cutoffVgmDate: '', setCutoffVgmDate: () => {},
    cutoffFilingDate: '', setCutoffFilingDate: () => {},
    linerList: [{ lin_id: 1, name: 'Maersk', scac: 'MAEU', is_on_intra: true, has_portal: false }],
    ...over,
  })

  it('renders labelled controls and the paste textarea', () => {
    renderStep('record-cutoff', booking(), cutoffProps())
    expect(screen.getByRole('combobox', { name: 'Shipping Line / Liner' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Cutoff Schedule' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Cutoff Schedule' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Notes (optional)' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'SI/BL Cutoff Date' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Record Cutoff & Send/ })).toBeEnabled()
  })

  it('the Paste / Upload toggle shows the mode and switches it', async () => {
    const user = userEvent.setup()
    const setCutoffMode = vi.fn()
    renderStep('record-cutoff', booking(), cutoffProps({ setCutoffMode }))
    const paste = screen.getByRole('button', { name: 'Paste' })
    const upload = screen.getByRole('button', { name: 'Upload' })
    expect(paste).toHaveAttribute('aria-pressed', 'true')
    expect(paste).toHaveClass('bg-primary')
    expect(upload).toHaveAttribute('aria-pressed', 'false')
    await user.click(upload)
    expect(setCutoffMode).toHaveBeenCalledWith('upload')
  })

  it('upload mode reads the chosen file into name and data-URL content, and remove clears both', async () => {
    const user = userEvent.setup()
    const setCutoffFileName = vi.fn()
    const setCutoffContent = vi.fn()
    const { container, rerender } = renderStep('record-cutoff', booking(), cutoffProps({ cutoffMode: 'upload', setCutoffFileName, setCutoffContent }))
    expect(fileInput(container)).toHaveAttribute('accept', '.pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.txt')
    const file = new File(['cutoff'], 'cutoff.txt', { type: 'text/plain' })
    await user.upload(fileInput(container), file)
    expect(setCutoffFileName).toHaveBeenCalledWith('cutoff.txt')
    await waitFor(() => expect(setCutoffContent).toHaveBeenCalledWith(expect.stringMatching(/^data:text\/plain;base64,/)))
    rerender(<></>)
    renderStep('record-cutoff', booking(), cutoffProps({ cutoffMode: 'upload', cutoffFileName: 'cutoff.txt', setCutoffFileName, setCutoffContent }))
    expect(screen.getByRole('button', { name: 'Replace file' })).toBeInTheDocument()
    setCutoffFileName.mockClear(); setCutoffContent.mockClear()
    await user.click(screen.getByRole('button', { name: 'Remove cutoff.txt' }))
    expect(setCutoffFileName).toHaveBeenCalledWith('')
    expect(setCutoffContent).toHaveBeenCalledWith('')
  })

  it('the release order reference lists the filled rows and collapses', async () => {
    const user = userEvent.setup()
    const setRoRefCollapsed = vi.fn()
    renderStep('record-cutoff', booking({ release_order_fields: ro }), cutoffProps({ setRoRefCollapsed }))
    const toggle = screen.getByRole('button', { name: /Release Order Reference/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Coconut Milk')).toBeInTheDocument()
    expect(screen.getByText('16000 kg')).toBeInTheDocument()
    expect(screen.queryByText('Depot Address')).not.toBeInTheDocument() // empty value is skipped
    await user.click(toggle)
    expect(setRoRefCollapsed).toHaveBeenCalledWith(true)
  })
})

describe('InlineStepForms request-si', () => {
  const siProps = (over: Partial<InlineStepFormsProps> = {}): Partial<InlineStepFormsProps> => ({
    vgmCertFileName: '', setVgmCertFileName: () => {}, setVgmCertContent: () => {},
    ...over,
  })
  const siBooking = booking({ si_cutoff_date: '2020-01-01', vgm_cutoff_date: '2020-01-02' })

  it('shows the overdue badge and the cutoff rows', () => {
    renderStep('request-si', siBooking, siProps())
    expect(screen.getByText(/^OVERDUE by \d+ day\(s\)$/)).toHaveClass('ui-badge--danger')
    expect(screen.getByText('SI/BL Cutoff')).toBeInTheDocument()
    expect(screen.getByText('VGM Cutoff')).toBeInTheDocument()
  })

  it('the send method toggle switches to WhatsApp and resets the email confirmation', async () => {
    const user = userEvent.setup()
    const setSendMethod = vi.fn()
    const setEmailConfirmed = vi.fn()
    renderStep('request-si', siBooking, siProps({ setSendMethod, setEmailConfirmed }))
    const group = screen.getByRole('group', { name: 'Contact Customer via' })
    expect(within(group).getByRole('button', { name: 'Email' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(group).getByRole('button', { name: 'WhatsApp' }))
    expect(setSendMethod).toHaveBeenCalledWith('whatsapp')
    expect(setEmailConfirmed).toHaveBeenCalledWith(false)
  })

  it('email: submit stays disabled until the address and the confirmation are in', async () => {
    const user = userEvent.setup()
    const setEmailConfirmed = vi.fn()
    const { unmount } = renderStep('request-si', siBooking, siProps({ setEmailConfirmed }))
    expect(screen.getByRole('button', { name: /Send Reminder via Email/ })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Open in Outlook/ })).not.toBeInTheDocument()
    unmount()
    renderStep('request-si', siBooking, siProps({ customerContactEmail: 'a@b.co', setEmailConfirmed }))
    await user.click(screen.getByRole('checkbox', { name: /I confirm that I have sent the cutoff reminder/ }))
    expect(setEmailConfirmed).toHaveBeenCalledWith(true)
    expect(screen.getByRole('button', { name: /Send Reminder via Email/ })).toBeDisabled()
  })

  it('email confirmed enables submit', () => {
    renderStep('request-si', siBooking, siProps({ customerContactEmail: 'a@b.co', emailConfirmed: true }))
    expect(screen.getByRole('button', { name: /Send Reminder via Email/ })).toBeEnabled()
  })

  it('the VGM certificate picker passes the chosen file on', async () => {
    const user = userEvent.setup()
    const setVgmCertFileName = vi.fn()
    const setVgmCertContent = vi.fn()
    const { container } = renderStep('request-si', siBooking, siProps({ setVgmCertFileName, setVgmCertContent }))
    expect(screen.getByRole('button', { name: 'Attach VGM certificate' })).toBeInTheDocument()
    await user.upload(fileInput(container), new File(['v'], 'vgm.pdf', { type: 'application/pdf' }))
    expect(setVgmCertFileName).toHaveBeenCalledWith('vgm.pdf')
    await waitFor(() => expect(setVgmCertContent).toHaveBeenCalledWith(expect.stringMatching(/^data:application\/pdf;base64,/)))
  })
})

const paFieldProps = (fields: Record<string, string>, over: Partial<InlineStepFormsProps> = {}): Partial<InlineStepFormsProps> => ({
  paField: (k: string) => fields[k] ?? '',
  setPaField: () => {},
  paCopied: false, setPaCopied: () => {},
  draftCollapsed: false, setDraftCollapsed: () => {},
  ...over,
})

describe('InlineStepForms send-pre-advice', () => {
  const paBooking = booking({ status: 'Booking Request Successful', delivery_type: 'door-to-door', bl_cutoff_date: '2026-12-05' } as Partial<Booking>)

  it('renders labelled fields; read-only ones stay read-only; typing updates the field', async () => {
    const user = userEvent.setup()
    const setPaField = vi.fn()
    renderStep('send-pre-advice', paBooking, paFieldProps({ booking_ref: 'BKG-TEST' }, { setPaField }))
    expect(screen.getByText('BL Cutoff: 2026-12-05')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Booking Ref' })).toHaveAttribute('readonly')
    expect(screen.getByRole('textbox', { name: 'Description of Goods' }).tagName).toBe('TEXTAREA')
    await user.type(screen.getByRole('textbox', { name: 'Agent Name' }), 'A')
    expect(setPaField).toHaveBeenCalledWith('door_agent', 'A')
  })

  it('the generated email copies to the clipboard and collapses; Copy sits outside the toggle', async () => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText')
    const setPaCopied = vi.fn()
    const setDraftCollapsed = vi.fn()
    renderStep('send-pre-advice', paBooking, paFieldProps({ door_agent: 'Door Co' }, { setPaCopied, setDraftCollapsed }))
    const toggle = screen.getByRole('button', { name: 'Generated Email' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const copy = screen.getByRole('button', { name: 'Copy' })
    expect(toggle).not.toContainElement(copy)
    await user.click(copy)
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Dear Door Co,'))
    expect(setPaCopied).toHaveBeenCalledWith(true)
    expect(setDraftCollapsed).not.toHaveBeenCalled()
    await user.click(toggle)
    expect(setDraftCollapsed).toHaveBeenCalledTimes(1)
  })

  it('a collapsed email hides the body and the Copy button', () => {
    renderStep('send-pre-advice', paBooking, paFieldProps({}, { draftCollapsed: true }))
    expect(screen.getByRole('button', { name: 'Generated Email' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Generated Email' })).not.toBeInTheDocument()
  })

  it('switching to WhatsApp resets both confirmations; submit needs the agent and the confirmation', async () => {
    const user = userEvent.setup()
    const setSendMethod = vi.fn(); const setWaConfirmed = vi.fn(); const setEmailConfirmed = vi.fn()
    const { unmount } = renderStep('send-pre-advice', paBooking, paFieldProps({ door_agent: 'Door Co' }, { setSendMethod, setWaConfirmed, setEmailConfirmed }))
    const group = screen.getByRole('group', { name: 'Send to Door Agent' })
    await user.click(within(group).getByRole('button', { name: 'WhatsApp' }))
    expect(setSendMethod).toHaveBeenCalledWith('whatsapp')
    expect(setWaConfirmed).toHaveBeenCalledWith(false)
    expect(setEmailConfirmed).toHaveBeenCalledWith(false)
    expect(screen.getByRole('button', { name: /Send Pre-Advice/ })).toBeDisabled()
    unmount()
    renderStep('send-pre-advice', paBooking, paFieldProps({ door_agent: 'Door Co' }, { sendMethod: 'whatsapp', waConfirmed: true }))
    expect(screen.getByRole('checkbox', { name: /I have sent the pre-advice via WhatsApp/ })).toBeChecked()
    expect(screen.getByRole('button', { name: /Send Pre-Advice/ })).toBeEnabled()
  })
})

describe('InlineStepForms send-pre-alert', () => {
  const praBooking = booking({ pre_advice_sent: true })

  it('issue-term selects show the empty choice as a dash and update the field', async () => {
    const user = userEvent.setup()
    const setPaField = vi.fn()
    renderStep('send-pre-alert', praBooking, paFieldProps({}, { setPaField }))
    const hblIssue = screen.getByRole('button', { name: /HBL Issue Term/ })
    expect(hblIssue).toHaveTextContent('-')
    await user.click(hblIssue)
    await user.click(screen.getByRole('option', { name: 'SURRENDER' }))
    expect(setPaField).toHaveBeenCalledWith('hbl_issue_term', 'SURRENDER')
  })

  it('submit needs the agent name and an email address', () => {
    const { unmount } = renderStep('send-pre-alert', praBooking, paFieldProps({ dest_agent: 'Dest Co', dest_agent_email: 'no-at' }))
    expect(screen.getByRole('button', { name: /Send Pre-Alert/ })).toBeDisabled()
    unmount()
    renderStep('send-pre-alert', praBooking, paFieldProps({ dest_agent: 'Dest Co', dest_agent_email: 'agent@dest.co' }))
    expect(screen.getByRole('button', { name: /Send Pre-Alert/ })).toBeEnabled()
    expect((screen.getByRole('textbox', { name: 'Generated Email' }) as HTMLTextAreaElement).value).toContain('Subject: Pre-Alert')
  })
})

describe('InlineStepForms release-booking', () => {
  const rbBooking = booking({ status: 'Release Order Received', release_order_attached: true, release_order_fields: ro })
  const rbProps = (over: Partial<InlineStepFormsProps> = {}): Partial<InlineStepFormsProps> => ({
    releasePhase: 'review', setReleasePhase: () => {},
    releaseDraft: '', setReleaseDraft: () => {},
    mkReleaseOrderDraft: () => 'DRAFT',
    draftCollapsed: false, setDraftCollapsed: () => {},
    ...over,
  })

  it('review: lists the release order and proceeds to the send phase', async () => {
    const user = userEvent.setup()
    const setReleasePhase = vi.fn()
    renderStep('release-booking', rbBooking, rbProps({ setReleasePhase }))
    expect(screen.getByText('Liner Reference')).toBeInTheDocument()
    expect(screen.getByText('Coconut Milk')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Proceed to Release/ }))
    expect(setReleasePhase).toHaveBeenCalledWith('send')
  })

  it('review without a release order: shows the notice and disables Proceed', () => {
    renderStep('release-booking', booking({ status: 'Booking Request Successful' }), rbProps())
    expect(screen.getByText('No Release Order Attached')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Proceed to Release/ })).toBeDisabled()
  })

  it('send: switching method rebuilds the draft and resets both confirmations; Back returns to review', async () => {
    const user = userEvent.setup()
    const setSendMethod = vi.fn(); const setReleaseDraft = vi.fn(); const setWaConfirmed = vi.fn(); const setEmailConfirmed = vi.fn()
    const setReleasePhase = vi.fn()
    const mkReleaseOrderDraft = vi.fn(() => 'WA DRAFT')
    renderStep('release-booking', rbBooking, rbProps({
      releasePhase: 'send', releaseDraft: 'Dear customer', setSendMethod, setReleaseDraft, setWaConfirmed, setEmailConfirmed, setReleasePhase, mkReleaseOrderDraft,
    }))
    await user.click(within(screen.getByRole('group', { name: 'Send via' })).getByRole('button', { name: 'WhatsApp' }))
    expect(setSendMethod).toHaveBeenCalledWith('whatsapp')
    expect(mkReleaseOrderDraft).toHaveBeenCalledWith(rbBooking, 'whatsapp')
    expect(setReleaseDraft).toHaveBeenCalledWith('WA DRAFT')
    expect(setWaConfirmed).toHaveBeenCalledWith(false)
    expect(setEmailConfirmed).toHaveBeenCalledWith(false)
    setReleaseDraft.mockClear()
    await user.type(screen.getByRole('textbox', { name: 'Email Draft' }), '!')
    expect(setReleaseDraft).toHaveBeenCalledWith('Dear customer!')
    await user.click(screen.getByRole('button', { name: /Back to Release Order Review/ }))
    expect(setReleasePhase).toHaveBeenCalledWith('review')
  })

  it('send: submit needs the email, the draft and the confirmation', () => {
    const { unmount } = renderStep('release-booking', rbBooking, rbProps({ releasePhase: 'send', releaseDraft: 'Dear customer', customerContactEmail: 'a@b.co' }))
    expect(screen.getByRole('button', { name: /Send Release Order via Email/ })).toBeDisabled()
    unmount()
    renderStep('release-booking', rbBooking, rbProps({ releasePhase: 'send', releaseDraft: 'Dear customer', customerContactEmail: 'a@b.co', emailConfirmed: true }))
    expect(screen.getByRole('button', { name: /Send Release Order via Email/ })).toBeEnabled()
  })
})

describe('InlineStepForms attach-release-order', () => {
  const emptyRo: ReleaseOrderFields = {
    reference_nbr: '', pickup_empty_date: '', validity_expiration_date: '', pickup_depot: '', pickup_depot_address: '',
    cargo_description: '', cargo_weight: '', cut_off_date: '', etd: '', eta: '',
  }

  it('renders the labelled fields; typing the reference updates roFields; submit needs a reference', async () => {
    const user = userEvent.setup()
    // The updater reads e.target.value, so it is applied while the change event runs, as React does.
    const applied: ReleaseOrderFields[] = []
    const setRoFields = vi.fn((u: ReleaseOrderFields | ((f: ReleaseOrderFields) => ReleaseOrderFields)) => { applied.push(typeof u === 'function' ? u(emptyRo) : u) })
    const { unmount } = renderStep('attach-release-order', booking({ status: 'Booking Request Successful' }), { roFields: emptyRo, setRoFields })
    for (const name of ['Pick Up Empty Date', 'Validity Expiration', 'Cut-Off Date', 'ETD', 'ETA (Destination)']) {
      expect(screen.getByRole('group', { name })).toBeInTheDocument()
    }
    expect(screen.getByRole('textbox', { name: 'Notes for CS (optional)' }).tagName).toBe('TEXTAREA')
    expect(screen.getByRole('button', { name: /Send Release Order to CS/ })).toBeDisabled()
    await user.type(screen.getByRole('textbox', { name: 'Reference Nbr' }), 'E')
    expect(applied).toEqual([{ ...emptyRo, reference_nbr: 'E' }])
    unmount()
    renderStep('attach-release-order', booking({ status: 'Booking Request Successful' }), { roFields: { ...emptyRo, reference_nbr: 'EBKG1' }, setRoFields })
    expect(screen.getByRole('button', { name: /Send Release Order to CS/ })).toBeEnabled()
  })
})

describe('InlineStepForms confirm-liner-booking', () => {
  const cbBooking = booking({ status: 'RA Assigned' })

  it('nothing chosen: both toggles unpressed and submit disabled; clicking sets the choice', async () => {
    const user = userEvent.setup()
    const setLinerBooked = vi.fn()
    renderStep('confirm-liner-booking', cbBooking, { linerBooked: '', setLinerBooked })
    const group = screen.getByRole('group', { name: 'Was the liner booking confirmed?' })
    expect(within(group).getByRole('button', { name: 'Yes, booked' })).toHaveAttribute('aria-pressed', 'false')
    expect(within(group).getByRole('button', { name: "No, couldn't book" })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Confirm Liner Booking' })).toBeDisabled()
    await user.click(within(group).getByRole('button', { name: "No, couldn't book" }))
    expect(setLinerBooked).toHaveBeenCalledWith('no')
  })

  it('yes: success colour and an enabled primary submit', () => {
    renderStep('confirm-liner-booking', cbBooking, { linerBooked: 'yes', setLinerBooked: () => {} })
    expect(screen.getByRole('button', { name: 'Yes, booked' })).toHaveClass('bg-success', 'text-white')
    expect(screen.getByRole('button', { name: "No, couldn't book" })).not.toHaveClass('bg-danger')
    expect(screen.queryByRole('textbox', { name: 'Reason (required)' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm Liner Booking' })).toBeEnabled()
  })

  it('no: danger colour, a required reason, and a danger submit enabled once the reason is in', () => {
    const { unmount } = renderStep('confirm-liner-booking', cbBooking, { linerBooked: 'no', setLinerBooked: () => {} })
    expect(screen.getByRole('button', { name: "No, couldn't book" })).toHaveClass('bg-danger', 'text-white')
    expect(screen.getByRole('textbox', { name: 'Reason (required)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Revert to Pending Liner' })).toBeDisabled()
    unmount()
    renderStep('confirm-liner-booking', cbBooking, { linerBooked: 'no', setLinerBooked: () => {}, formNote: 'No space' })
    const submit = screen.getByRole('button', { name: 'Revert to Pending Liner' })
    expect(submit).toBeEnabled()
    expect(submit).toHaveClass('ui-button--danger')
  })
})

// ── Part 2b (SI, vessel, BL and booking request steps) ─────────────────────

const rec = (values: Record<string, string>) => (k: string) => values[k] ?? ''

describe('InlineStepForms submit-si', () => {
  const siProps = (over: Partial<InlineStepFormsProps> = {}): Partial<InlineStepFormsProps> => ({
    siMode: 'paste', setSiMode: () => {}, siContent: '', setSiContent: () => {},
    siFileName: '', setSiFileName: () => {}, inttraSiLoading: false,
    vgmCertFileName: '', setVgmCertFileName: () => {}, setVgmCertContent: () => {},
    ...over,
  })

  it('needs SI content and no running INTTRA call before Record SI is enabled', () => {
    const { unmount } = renderStep('submit-si', booking(), siProps())
    expect(screen.getByRole('button', { name: 'Record SI' })).toBeDisabled()
    unmount()
    const r2 = renderStep('submit-si', booking(), siProps({ siContent: 'SHIPPER: X', vgmCertFileName: 'vgm.pdf' }))
    expect(screen.getByRole('button', { name: 'Record SI (VGM attached)' })).toBeEnabled()
    r2.unmount()
    renderStep('submit-si', booking(), siProps({ siContent: 'SHIPPER: X', inttraSiLoading: true }))
    expect(screen.getByRole('button', { name: 'Record SI' })).toBeDisabled()
  })

  it('the Paste/Upload toggle is a pressed group, and typing pastes the SI text', async () => {
    const user = userEvent.setup()
    const setSiMode = vi.fn()
    const setSiContent = vi.fn()
    renderStep('submit-si', booking(), siProps({ setSiMode, setSiContent }))
    const group = screen.getByRole('group', { name: 'SI Document' })
    expect(within(group).getByRole('button', { name: 'Paste' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(group).getByRole('button', { name: 'Paste' })).toHaveClass('bg-primary')
    await user.click(within(group).getByRole('button', { name: 'Upload' }))
    expect(setSiMode).toHaveBeenCalledWith('upload')
    await user.type(screen.getByRole('textbox', { name: 'SI Document' }), 'A')
    expect(setSiContent).toHaveBeenCalledWith('A')
  })

  it('upload reads the SI and VGM files into name and data-URL content; remove clears them', async () => {
    const user = userEvent.setup()
    const setSiFileName = vi.fn(), setSiContent = vi.fn(), setVgmCertFileName = vi.fn(), setVgmCertContent = vi.fn()
    const { container, unmount } = renderStep('submit-si', booking(), siProps({ siMode: 'upload', setSiFileName, setSiContent, setVgmCertFileName, setVgmCertContent }))
    const inputs = container.querySelectorAll('input[type="file"]')
    expect(inputs[0]).toHaveAttribute('accept', '.pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.txt,.doc,.docx')
    expect(inputs[1]).toHaveAttribute('accept', '.pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.doc,.docx')
    await user.upload(inputs[0] as HTMLInputElement, new File(['si'], 'si.txt', { type: 'text/plain' }))
    await user.upload(inputs[1] as HTMLInputElement, new File(['v'], 'vgm.pdf', { type: 'application/pdf' }))
    expect(setSiFileName).toHaveBeenCalledWith('si.txt')
    expect(setVgmCertFileName).toHaveBeenCalledWith('vgm.pdf')
    await waitFor(() => expect(setSiContent).toHaveBeenCalledWith(expect.stringMatching(/^data:text\/plain;base64,/)))
    await waitFor(() => expect(setVgmCertContent).toHaveBeenCalledWith(expect.stringMatching(/^data:application\/pdf;base64,/)))
    unmount()
    renderStep('submit-si', booking(), siProps({ siMode: 'upload', siFileName: 'si.txt', vgmCertFileName: 'vgm.pdf', setSiFileName, setSiContent, setVgmCertFileName, setVgmCertContent }))
    await user.click(screen.getByRole('button', { name: 'Remove si.txt' }))
    expect(setSiFileName).toHaveBeenLastCalledWith('')
    expect(setSiContent).toHaveBeenLastCalledWith('')
    await user.click(screen.getByRole('button', { name: 'Remove vgm.pdf' }))
    expect(setVgmCertFileName).toHaveBeenLastCalledWith('')
    expect(setVgmCertContent).toHaveBeenLastCalledWith('')
  })
})

describe('InlineStepForms generate-si', () => {
  const gsProps = (fields: Record<string, string>, over: Partial<InlineStepFormsProps> = {}): Partial<InlineStepFormsProps> => ({
    siField: rec(fields), setSiField: () => {}, siIsNvocc: true,
    siEmailShow: false, setSiEmailShow: () => {}, siEmailDraft: '', setSiEmailDraft: () => {},
    siLinerEmail: '', setSiLinerEmail: () => {},
    ...over,
  })

  it('non-NVOCC shows read-only liner and booking ref and an enabled confirm button', async () => {
    const user = userEvent.setup()
    const setFormNote = vi.fn()
    renderStep('generate-si', booking(), gsProps({}, { siIsNvocc: false, setFormNote }))
    expect(screen.getByRole('textbox', { name: 'Shipping Line' })).toHaveValue('Maersk')
    expect(screen.getByRole('textbox', { name: 'Booking Ref' })).toHaveAttribute('readonly')
    expect(screen.getByRole('button', { name: 'Confirm SI Submitted' })).toBeEnabled()
    await user.type(screen.getByRole('textbox', { name: 'Notes (optional)' }), 'x')
    expect(setFormNote).toHaveBeenCalledWith('x')
  })

  it('NVOCC needs shipper and consignee names; Freight and BL Type update their fields', async () => {
    const user = userEvent.setup()
    const setSiField = vi.fn()
    const { unmount } = renderStep('generate-si', booking(), gsProps({ freight: 'PREPAID', bl_type: 'ORIGINAL', shipper_name: 'S' }, { setSiField }))
    expect(screen.getByRole('button', { name: 'Generate SI Document' })).toBeDisabled()
    const freight = screen.getByRole('group', { name: 'Freight' })
    expect(within(freight).getByRole('button', { name: 'PREPAID' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(freight).getByRole('button', { name: 'COLLECT' })).toHaveAttribute('aria-pressed', 'false')
    await user.click(within(freight).getByRole('button', { name: 'COLLECT' }))
    expect(setSiField).toHaveBeenCalledWith('freight', 'COLLECT')
    await user.click(within(screen.getByRole('group', { name: 'Shipped on Board' })).getByRole('button', { name: 'NO' }))
    expect(setSiField).toHaveBeenCalledWith('shipped_on_board', 'NO')
    await user.click(screen.getByRole('button', { name: /BL Type/ }))
    await user.click(screen.getByRole('option', { name: 'TELEX RELEASE' }))
    expect(setSiField).toHaveBeenCalledWith('bl_type', 'TELEX RELEASE')
    await user.type(screen.getByRole('textbox', { name: 'Shipper Name' }), 'X')
    expect(setSiField).toHaveBeenCalledWith('shipper_name', 'SX')
    unmount()
    renderStep('generate-si', booking(), gsProps({ shipper_name: 'S', consignee_name: 'C' }))
    expect(screen.getByRole('button', { name: 'Generate SI Document' })).toBeEnabled()
  })

  it('the SOB Date picker round-trips an ISO date', async () => {
    const setSiField = vi.fn()
    renderStep('generate-si', booking(), gsProps({ sob_date: '2026-12-05' }, { setSiField }))
    const group = screen.getByRole('group', { name: 'SOB Date' })
    expect(within(group).getByRole('spinbutton', { name: /day/ })).toHaveTextContent('05')
    expect(within(group).getByRole('spinbutton', { name: /year/ })).toHaveTextContent('2026')
  })

  it('Open in Outlook needs an email; View Email Draft builds the draft; the shown draft can be edited and collapsed', async () => {
    const user = userEvent.setup()
    const setSiEmailDraft = vi.fn(), setSiEmailShow = vi.fn()
    const fields = { booking_ref: 'BKG-TEST', pol: 'Colombo', pod: 'Hamburg', to_liner: 'HL' }
    const { unmount } = renderStep('generate-si', booking(), gsProps(fields, { setSiEmailDraft, setSiEmailShow, siLinerEmail: 'bl' }))
    expect(screen.getByRole('button', { name: 'Open in Outlook' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'View Email Draft' }))
    expect(setSiEmailDraft).toHaveBeenCalledWith(expect.stringMatching(/^Subject: Shipping Instructions .* BKG-TEST - Colombo → Hamburg\nDear HL,/))
    expect(setSiEmailShow).toHaveBeenCalledWith(true)
    unmount()
    setSiEmailDraft.mockClear()
    renderStep('generate-si', booking(), gsProps(fields, { setSiEmailDraft, setSiEmailShow, siEmailShow: true, siEmailDraft: 'Subject: X', siLinerEmail: 'bl@hl.com' }))
    expect(screen.getByRole('button', { name: 'Open in Outlook' })).toBeEnabled()
    const draft = screen.getByRole('textbox', { name: 'Email Draft to Liner' })
    expect(draft).toHaveClass('font-mono')
    await user.type(draft, '!')
    expect(setSiEmailDraft).toHaveBeenCalledWith('Subject: X!')
    await user.click(screen.getByRole('button', { name: 'Collapse' }))
    expect(setSiEmailShow).toHaveBeenCalledWith(false)
  })
})

describe('InlineStepForms save-vessel-schedule', () => {
  const now = new Date().toISOString()
  const schedule = (id: string, voyage: string, type: 'FCL' | 'CONSOL') => ({
    id, vessel_name: 'MSC Aurora', voyage_number: voyage, schedule_type: type, pol: 'Colombo', eta_pol: '', etd_pol: '2026-12-03',
    routing_type: 'DIRECT' as const, final_pod: 'Durban', eta_fpod: '2026-12-20', remarks: 'R', agent: 'A', created_at: now, created_by: 1,
  })
  const svsProps = (over: Partial<InlineStepFormsProps> = {}): Partial<InlineStepFormsProps> => ({
    bookings: [], vesselSchedules: [], vesselScheduleType: 'FCL', setVesselScheduleType: () => {},
    formVessel: '', setFormVessel: () => {}, formVoyage: '', setFormVoyage: () => {},
    vesselPol: '', setVesselPol: () => {}, vesselEtaPol: '', setVesselEtaPol: () => {}, vesselEtdPol: '', setVesselEtdPol: () => {},
    vesselRoutingType: 'DIRECT', setVesselRoutingType: () => {}, vesselFinalPod: '', setVesselFinalPod: () => {},
    vesselEtaFpod: '', setVesselEtaFpod: () => {}, vesselRemarks: '', setVesselRemarks: () => {}, vesselAgent: '', setVesselAgent: () => {},
    selectedReleaseOrderId: '', setSelectedReleaseOrderId: () => {}, showVesselSuggestions: false, setShowVesselSuggestions: () => {},
    activeRole: 'cs', onAddVesselSchedule: () => {}, onMarkBlVesselConfirmed: () => {}, onLogActivity: () => {}, onFlash: () => {},
    setVesselCreatedPrompt: () => {}, setActionModal: () => {},
    ...over,
  })

  it('the schedule type toggle is a pressed group; Routing Type round-trips', async () => {
    const user = userEvent.setup()
    const setVesselScheduleType = vi.fn(), setVesselRoutingType = vi.fn()
    renderStep('save-vessel-schedule', booking(), svsProps({ setVesselScheduleType, setVesselRoutingType, vesselRoutingType: 'TRANSSHIPMENT' }))
    const group = screen.getByRole('group', { name: 'Vessel Schedule Type' })
    expect(within(group).getByRole('button', { name: 'FCL' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(group).getByRole('button', { name: 'BOTH' }))
    expect(setVesselScheduleType).toHaveBeenCalledWith('BOTH')
    const routing = screen.getByRole('button', { name: /Routing Type/ })
    expect(routing).toHaveTextContent('Transshipment')
    await user.click(routing)
    await user.click(screen.getByRole('option', { name: 'Direct' }))
    expect(setVesselRoutingType).toHaveBeenCalledWith('DIRECT')
  })

  it('picking a release order pre-fills the vessel fields', async () => {
    const user = userEvent.setup()
    const setSelectedReleaseOrderId = vi.fn(), setFormVessel = vi.fn(), setFormVoyage = vi.fn(), setVesselEtdPol = vi.fn()
    const roBkg = booking({ id: 'BKG-RO', release_order_fields: ro })
    renderStep('save-vessel-schedule', booking(), svsProps({ bookings: [roBkg], setSelectedReleaseOrderId, setFormVessel, setFormVoyage, setVesselEtdPol }))
    await user.click(screen.getByRole('button', { name: /Pre-fill from Release Order/ }))
    await user.click(screen.getByRole('option', { name: /TEST VESSEL \/ V001/ }))
    expect(setSelectedReleaseOrderId).toHaveBeenCalledWith('BKG-RO')
    expect(setFormVessel).toHaveBeenCalledWith('TEST VESSEL')
    expect(setFormVoyage).toHaveBeenCalledWith('V001')
    expect(setVesselEtdPol).toHaveBeenCalledWith('2026-12-06')
  })

  it('typing shows suggestions; picking one fills the whole schedule and hides them', async () => {
    const user = userEvent.setup()
    const setFormVessel = vi.fn(), setFormVoyage = vi.fn(), setVesselScheduleType = vi.fn(), setShowVesselSuggestions = vi.fn()
    renderStep('save-vessel-schedule', booking(), svsProps({
      formVessel: 'MSC', showVesselSuggestions: true, vesselSchedules: [schedule('VS-1', 'AU-112E', 'FCL'), schedule('VS-2', 'AU-113W', 'CONSOL')],
      setFormVessel, setFormVoyage, setVesselScheduleType, setShowVesselSuggestions,
    }))
    const vessel = screen.getByRole('combobox', { name: 'Vessel' })
    await user.type(vessel, 'X')
    expect(setFormVessel).toHaveBeenCalledWith('MSCX')
    expect(setShowVesselSuggestions).toHaveBeenCalledWith(true)
    await user.click(screen.getByRole('option', { name: /AU-113W/ }))
    expect(setFormVessel).toHaveBeenLastCalledWith('MSC Aurora')
    expect(setFormVoyage).toHaveBeenCalledWith('AU-113W')
    expect(setVesselScheduleType).toHaveBeenCalledWith('CONSOL')
    expect(setShowVesselSuggestions).toHaveBeenLastCalledWith(false)
  })

  it('focusing a pre-filled Vessel field shows the recent suggestions, with a constant hint', async () => {
    const user = userEvent.setup()
    renderStep('save-vessel-schedule', booking(), svsProps({
      formVessel: 'MSC Aurora', formVoyage: 'RA-1', vesselSchedules: [schedule('VS-1', 'AU-112E', 'FCL'), schedule('VS-2', 'AU-113W', 'CONSOL')],
    }))
    expect(screen.getByText('Recent vessels from the last 2 weeks')).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'Vessel' }))
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual([
      expect.stringMatching(/^MSC Aurora \/ AU-112E/), expect.stringMatching(/^MSC Aurora \/ AU-113W/),
    ])
  })

  it('right after a pick the list stays closed; leaving the field shows it again next time', async () => {
    const user = userEvent.setup()
    const setShowVesselSuggestions = vi.fn()
    renderStep('save-vessel-schedule', booking(), svsProps({
      formVessel: 'MSC Aurora', formVoyage: 'AU-113W', showVesselSuggestions: false, setShowVesselSuggestions,
      vesselSchedules: [schedule('VS-1', 'AU-112E', 'FCL'), schedule('VS-2', 'AU-113W', 'CONSOL')],
    }))
    await user.click(screen.getByRole('combobox', { name: 'Vessel' }))
    expect(screen.queryByRole('option')).not.toBeInTheDocument()
    await user.tab()
    expect(setShowVesselSuggestions).toHaveBeenCalledWith(true)
  })

  it('dates have a clear button; submit needs vessel and voyage and saves the schedule', async () => {
    const user = userEvent.setup()
    const setVesselEtdPol = vi.fn(), onAddVesselSchedule = vi.fn(), setActionModal = vi.fn()
    const { unmount } = renderStep('save-vessel-schedule', booking(), svsProps({ formVessel: 'V' }))
    expect(screen.getByRole('button', { name: 'Confirm Vessel Schedule →' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Clear ETD POL' })).not.toBeInTheDocument()
    unmount()
    renderStep('save-vessel-schedule', booking(), svsProps({ formVessel: ' V ', formVoyage: 'Y', vesselEtdPol: '2026-12-03', setVesselEtdPol, onAddVesselSchedule, setActionModal }))
    await user.click(screen.getByRole('button', { name: 'Clear ETD POL' }))
    expect(setVesselEtdPol).toHaveBeenCalledWith('')
    await user.click(screen.getByRole('button', { name: 'Confirm Vessel Schedule →' }))
    expect(onAddVesselSchedule).toHaveBeenCalledWith(expect.objectContaining({ vessel_name: 'V', voyage_number: 'Y', etd_pol: '2026-12-03', schedule_type: 'FCL' }))
    expect(setActionModal).toHaveBeenCalledWith(null)
  })
})

describe('InlineStepForms create-vessel-booking', () => {
  const cvbProps = (over: Partial<InlineStepFormsProps> = {}): Partial<InlineStepFormsProps> => ({
    formVessel: '', setFormVessel: () => {}, formVoyage: '', setFormVoyage: () => {},
    vesselPol: '', setVesselPol: () => {}, vesselFinalPod: '', setVesselFinalPod: () => {},
    vesselEtdPol: '', setVesselEtdPol: () => {}, vesselEtaFpod: '', setVesselEtaFpod: () => {}, vesselRoutingType: 'DIRECT',
    unknownVoyageWarning: null, setUnknownVoyageWarning: () => {}, voyageDropOpen: false, setVoyageDropOpen: () => {},
    vesselPickedRef: { current: false }, voyagePickedRef: { current: false },
    bkgField: rec({ hbl_issue_term: '' }), setBkgField: () => {},
    activeRole: 'cs', onMarkBlBookingCreated: () => {}, onLogActivity: () => {}, onFlash: () => {}, setActionModal: () => {}, setActiveStep: () => {},
    ...over,
  })

  it('picking a voyage fills the vessel, ports and dates', async () => {
    const user = userEvent.setup()
    const setFormVessel = vi.fn(), setFormVoyage = vi.fn(), setVesselPol = vi.fn(), setVesselFinalPod = vi.fn()
    const voyagePickedRef = { current: false }
    renderStep('create-vessel-booking', booking(), cvbProps({ formVoyage: 'CE-5', setFormVessel, setFormVoyage, setVesselPol, setVesselFinalPod, voyagePickedRef }))
    await user.click(screen.getByRole('combobox', { name: 'Voyage' }))
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual([
      expect.stringMatching(/^CE-509E · Colombo Express · Hapag-Lloyd/), expect.stringMatching(/^CE-510W · Colombo Express/),
    ])
    await user.click(screen.getByRole('option', { name: /CE-510W/ }))
    // Items are keyed by id (OV-002); the pick maps back and stores the voyage number.
    expect(setFormVoyage).toHaveBeenCalledWith('OV-002')
    expect(setFormVoyage).toHaveBeenLastCalledWith('CE-510W')
    expect(setFormVessel).toHaveBeenCalledWith('Colombo Express')
    expect(setVesselPol).toHaveBeenCalledWith('Colombo')
    expect(setVesselFinalPod).toHaveBeenCalledWith('Rotterdam')
    expect(voyagePickedRef.current).toBe(true)
  })

  it('leaving the vessel field with an unknown name raises the warning; a picked name does not', async () => {
    const user = userEvent.setup()
    const setUnknownVoyageWarning = vi.fn()
    const { unmount } = renderStep('create-vessel-booking', booking(), cvbProps({ formVessel: 'MSC Imaginary', setUnknownVoyageWarning }))
    await user.click(screen.getByRole('combobox', { name: 'Vessel' }))
    await user.tab()
    await waitFor(() => expect(setUnknownVoyageWarning).toHaveBeenCalledWith({ field: 'vessel', value: 'MSC Imaginary' }))
    unmount()
    setUnknownVoyageWarning.mockClear()
    const vesselPickedRef = { current: false }
    renderStep('create-vessel-booking', booking(), cvbProps({ formVessel: 'Ever', setUnknownVoyageWarning, vesselPickedRef }))
    await user.click(screen.getByRole('combobox', { name: 'Vessel' }))
    await user.click(screen.getByRole('option', { name: /Ever Apex/ }))
    expect(vesselPickedRef.current).toBe(true)
    await user.tab()
    await new Promise(r => setTimeout(r, 200))
    expect(setUnknownVoyageWarning).not.toHaveBeenCalled()
    expect(vesselPickedRef.current).toBe(false)
  })

  it('leaving the voyage field with an unknown number raises the voyage warning', async () => {
    const user = userEvent.setup()
    const setUnknownVoyageWarning = vi.fn(), setVoyageDropOpen = vi.fn()
    renderStep('create-vessel-booking', booking(), cvbProps({ formVoyage: 'ZZ-999', setUnknownVoyageWarning, setVoyageDropOpen }))
    await user.click(screen.getByRole('combobox', { name: 'Voyage' }))
    await user.tab()
    await waitFor(() => expect(setUnknownVoyageWarning).toHaveBeenCalledWith({ field: 'voyage', value: 'ZZ-999' }))
    expect(setVoyageDropOpen).toHaveBeenCalledWith(true)
  })

  it('the warning dialog keeps editing or goes to the vessel step', async () => {
    const user = userEvent.setup()
    const setUnknownVoyageWarning = vi.fn(), setActionModal = vi.fn(), setActiveStep = vi.fn()
    renderStep('create-vessel-booking', booking(), cvbProps({ unknownVoyageWarning: { field: 'voyage', value: 'ZZ-1' }, setUnknownVoyageWarning, setActionModal, setActiveStep }))
    const dialog = screen.getByRole('dialog', { name: 'Voyage Not Found' })
    expect(dialog).toHaveTextContent('"ZZ-1" does not match any open voyage record.')
    await user.click(within(dialog).getByRole('button', { name: 'Keep Editing' }))
    expect(setUnknownVoyageWarning).toHaveBeenCalledWith(null)
    await user.click(within(dialog).getByRole('button', { name: 'Go to Vessel Step' }))
    expect(setActionModal).toHaveBeenCalledWith(null)
    expect(setActiveStep).toHaveBeenCalledWith('cs-bl-vessel')
  })

  it('B/L Format asks for a format while it is empty', async () => {
    const user = userEvent.setup()
    const setBkgField = vi.fn()
    renderStep('create-vessel-booking', booking(), cvbProps({ setBkgField }))
    const format = screen.getByRole('button', { name: /B\/L Format$/ })
    expect(format).toHaveTextContent('SELECT HBL FORMAT')
    expect(screen.getByRole('button', { name: /Cargo Type$/ })).toHaveTextContent('- Select -')
    await user.click(format)
    await user.click(screen.getByRole('option', { name: 'CLS' }))
    expect(setBkgField).toHaveBeenCalledWith('bl_format', 'CLS')
  })

  it('selects show the empty choice as a dash and update the booking field; Save Booking records it', async () => {
    const user = userEvent.setup()
    const setBkgField = vi.fn(), onMarkBlBookingCreated = vi.fn()
    renderStep('create-vessel-booking', booking(), cvbProps({ setBkgField, onMarkBlBookingCreated }))
    const term = screen.getByRole('button', { name: /HB\/L Issue Term/ })
    expect(term).toHaveTextContent('-')
    await user.click(term)
    await user.click(screen.getByRole('option', { name: 'SEAWAY' }))
    expect(setBkgField).toHaveBeenCalledWith('hbl_issue_term', 'SEAWAY')
    expect(screen.getByRole('textbox', { name: 'Port of Loading' })).toHaveAttribute('readonly')
    await user.click(screen.getByRole('button', { name: 'Save Booking →' }))
    expect(onMarkBlBookingCreated).toHaveBeenCalledWith('BKG-TEST')
  })
})

describe('InlineStepForms create-hbl', () => {
  const containerRow = { containerNo: 'C1', size: '40', type: 'HC', shipmentType: 'FCL/FCL', sealNo: '', packages: '', packageType: '', grossWeight: '', cbm: '' }
  const hblProps = (over: Partial<InlineStepFormsProps> = {}): Partial<InlineStepFormsProps> => ({
    hblField: rec({ holdCargo: '1' }), setHblField: () => {}, hblContainers: [containerRow], setHblContainers: () => {},
    hblCollapsed: {}, toggleHblSection: () => {},
    ...over,
  })

  it('section headings are disclosure buttons; a collapsed section hides its fields', async () => {
    const user = userEvent.setup()
    const toggleHblSection = vi.fn()
    const { unmount } = renderStep('create-hbl', booking(), hblProps({ toggleHblSection }))
    const head = screen.getByRole('button', { name: /^B\/L Details/ })
    expect(head).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('textbox', { name: 'Custom BL #' })).toBeInTheDocument()
    await user.click(head)
    expect(toggleHblSection).toHaveBeenCalledWith('hbl-bl')
    unmount()
    renderStep('create-hbl', booking(), hblProps({ hblCollapsed: { 'hbl-bl': true } }))
    expect(screen.getByRole('button', { name: /^B\/L Details/ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('textbox', { name: 'Custom BL #' })).not.toBeInTheDocument()
  })

  it('Container Type shows the prompt while the booking has none', () => {
    renderStep('create-hbl', booking(), hblProps())
    expect(screen.getByRole('button', { name: /Container Type$/ })).toHaveTextContent('- Select -')
  })

  it('checkboxes store "1"/"0"; dates and selects update their fields', async () => {
    const user = userEvent.setup()
    const setHblField = vi.fn()
    renderStep('create-hbl', booking(), hblProps({ setHblField }))
    const hold = screen.getByRole('checkbox', { name: 'Hold Cargo' })
    expect(hold).toBeChecked()
    await user.click(hold)
    expect(setHblField).toHaveBeenCalledWith('holdCargo', '0')
    await user.click(screen.getByRole('checkbox', { name: 'Draft Confirmed' }))
    expect(setHblField).toHaveBeenCalledWith('draftConfirmed', '1')
    await user.click(screen.getByRole('button', { name: /Incoterm$/ }))
    await user.click(screen.getByRole('option', { name: 'FOB' }))
    expect(setHblField).toHaveBeenCalledWith('incoterm', 'FOB')
    expect(screen.getByRole('group', { name: 'ETA Destination' })).toBeInTheDocument()
  })

  it('container rows edit, add and remove through setHblContainers', async () => {
    const user = userEvent.setup()
    const setHblContainers = vi.fn()
    const { unmount } = renderStep('create-hbl', booking(), hblProps({ setHblContainers }))
    expect(screen.queryByRole('button', { name: 'Remove container row 1' })).not.toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Seal No row 1' }), 'S')
    expect(setHblContainers).toHaveBeenLastCalledWith([{ ...containerRow, sealNo: 'S' }])
    await user.click(screen.getByRole('button', { name: '+ Add Container' }))
    expect(setHblContainers).toHaveBeenLastCalledWith([containerRow, { containerNo: '', size: '20', type: 'GP', shipmentType: 'FCL/FCL', sealNo: '', packages: '', packageType: '', grossWeight: '', cbm: '' }])
    unmount()
    renderStep('create-hbl', booking(), hblProps({ setHblContainers, hblContainers: [containerRow, { ...containerRow, containerNo: 'C2' }] }))
    await user.click(screen.getByRole('button', { name: 'Remove container row 1' }))
    expect(setHblContainers).toHaveBeenLastCalledWith([{ ...containerRow, containerNo: 'C2' }])
  })
})

describe('InlineStepForms create-bl', () => {
  const hb = (id: string, no: string) => booking({ id, house_bl_number: no, house_bl_created: true, master_bl_recorded: false, status: 'Released' })
  const blProps = (over: Partial<InlineStepFormsProps> = {}): Partial<InlineStepFormsProps> => ({
    mblField: rec({}), setMblField: () => {}, hblField: rec({}), setHblField: () => {}, setMblContainers: () => {},
    mblSelectedHblIds: [], setMblSelectedHblIds: () => {}, mblHblSearch: '', setMblHblSearch: () => {},
    hblCollapsed: {}, toggleHblSection: () => {}, bookings: [hb('B1', 'HBL-1'), hb('B2', 'HBL-2')],
    ...over,
  })

  it('ticking an HBL adds it to the selection and rebuilds the B/L table', async () => {
    const user = userEvent.setup()
    const setMblSelectedHblIds = vi.fn(), setMblContainers = vi.fn()
    renderStep('create-bl', booking(), blProps({ setMblSelectedHblIds, setMblContainers }))
    const row = screen.getByRole('checkbox', { name: /HBL-2/ })
    expect(row).not.toBeChecked()
    await user.click(row)
    const updater = setMblSelectedHblIds.mock.calls[0][0] as (prev: string[]) => string[]
    expect(updater(['B1'])).toEqual(['B1', 'B2'])
    expect(setMblContainers).toHaveBeenCalledWith([
      expect.objectContaining({ containerNo: 'HBL-1' }), expect.objectContaining({ containerNo: 'HBL-2' }),
    ])
  })

  it('submit needs shipper and consignee; the carrier draft checkboxes store "true"/""', async () => {
    const user = userEvent.setup()
    const setMblField = vi.fn()
    const { unmount } = renderStep('create-bl', booking(), blProps({ setMblField, mblField: rec({ shipperName: 'S', displayOnCarrierDraft: 'true' }) }))
    expect(screen.getByRole('button', { name: 'Record Master BL' })).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: 'Display on Carrier Draft' }))
    expect(setMblField).toHaveBeenCalledWith('displayOnCarrierDraft', '')
    await user.click(screen.getByRole('checkbox', { name: 'Display Container Numbers' }))
    expect(setMblField).toHaveBeenCalledWith('displayContainerNumbers', 'true')
    unmount()
    renderStep('create-bl', booking(), blProps({ mblField: rec({ shipperName: 'S', consigneeName: 'C' }), mblSelectedHblIds: ['B1'] }))
    expect(screen.getByRole('button', { name: 'Record Master BL' })).toBeEnabled()
    expect(screen.getByRole('checkbox', { name: /HBL-1/ })).toBeChecked()
    expect(screen.getByText('Selected: HBL-1')).toBeInTheDocument()
  })

  it('search filters the list and the clear button empties it', async () => {
    const user = userEvent.setup()
    const setMblHblSearch = vi.fn()
    renderStep('create-bl', booking(), blProps({ setMblHblSearch, mblHblSearch: 'zzz' }))
    expect(screen.getByText('No HBLs match your search.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(setMblHblSearch).toHaveBeenCalledWith('')
  })
})

describe('InlineStepForms booking-request', () => {
  type Ctn = { type: string; qty: number }
  const brProps = (over: Partial<InlineStepFormsProps> = {}): Partial<InlineStepFormsProps> => ({
    bkShippingLine: '', setBkShippingLine: () => {}, bkContainers: [{ type: "40'HC", qty: 2 }], setBkContainers: () => {},
    bkCommodity: '', setBkCommodity: () => {}, bkCargoReadyDate: '', setBkCargoReadyDate: () => {},
    bkVessel: '', setBkVessel: () => {}, bkVesselEtd: '', setBkVesselEtd: () => {}, bkVoyage: '', setBkVoyage: () => {},
    bkPod: '', setBkPod: () => {}, bkContractNo: '', setBkContractNo: () => {}, bkAgreedRate: '', setBkAgreedRate: () => {},
    bkRateRemark: '', setBkRateRemark: () => {}, bkDeliveryTerm: '', setBkDeliveryTerm: () => {}, bkHsCode: '', setBkHsCode: () => {},
    bkBlType: '', setBkBlType: () => {}, bkBookingType: '', setBkBookingType: () => {}, bkReeferTemp: '', setBkReeferTemp: () => {},
    bkDeliveryAgent: '', setBkDeliveryAgent: () => {}, bkSpecificRouting: '', setBkSpecificRouting: () => {},
    bkRaNumber: '', setBkRaNumber: () => {},
    linerList: [{ lin_id: 1, name: 'Maersk', scac: 'MAEU', is_on_intra: true, has_portal: false }],
    ...over,
  })
  const filled: Partial<InlineStepFormsProps> = {
    bkShippingLine: 'Maersk', bkVessel: 'V', bkVesselEtd: '2026-12-06', bkVoyage: 'Y', bkCargoReadyDate: '2026-12-01',
    bkAgreedRate: '1200', bkDeliveryTerm: 'CY/CY', bkHsCode: '2106', bkBlType: 'OBL',
  }

  it('lists the missing required fields and enables submit once they are filled', () => {
    const { unmount } = renderStep('booking-request', booking(), brProps())
    expect(screen.getByText('Missing required fields: Carrier, Vessel, ETD, Voyage, Cargo Ready Date, Agreed Rate, Delivery Term, HS Code, BL Type')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create Booking & Send to Procurement' })).toBeDisabled()
    unmount()
    renderStep('review-booking-request', booking(), brProps(filled))
    expect(screen.queryByText(/Missing required fields/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Assign RA Number & Move to Booking' })).toBeEnabled()
    const ready = screen.getByRole('group', { name: 'Cargo Ready Date' })
    expect(within(ready).getByRole('spinbutton', { name: /month/ })).toHaveTextContent('12')
    expect(within(ready).getByRole('spinbutton', { name: /year/ })).toHaveTextContent('2026')
  })

  it('marks the starred controls as required, and only those', () => {
    renderStep('booking-request', booking(), brProps())
    expect(screen.getByRole('spinbutton', { name: 'Quantity, container 1' })).toBeRequired()
    expect(screen.getByRole('button', { name: /Type, container 1$/ })).toHaveAccessibleDescription('Required')
    expect(screen.getByRole('radiogroup', { name: 'BL Type' })).toBeRequired()
    expect(screen.getByRole('textbox', { name: 'Vessel' })).toBeRequired()
    expect(screen.getByRole('radiogroup', { name: /MKL/ })).not.toBeRequired()
    expect(screen.getByRole('textbox', { name: 'Commodity' })).not.toBeRequired()
  })

  it('carrier is a select, or read-only when the accepted quotation fixed the liner', async () => {
    const user = userEvent.setup()
    const setBkShippingLine = vi.fn()
    const { unmount } = renderStep('booking-request', booking(), brProps({ setBkShippingLine }))
    await user.click(screen.getByRole('button', { name: /Carrier/ }))
    await user.click(screen.getByRole('option', { name: 'Maersk – MAEU' }))
    expect(setBkShippingLine).toHaveBeenCalledWith('Maersk')
    unmount()
    const lockedItem: WorkspaceItem = { ...item, type: 'booking', actionKind: 'booking-request', sourceData: { acceptedQuotation: { lin_id: 1 } } }
    render(<InlineStepForms {...({ ...brProps({ bkShippingLine: 'Maersk' }), selectedItem: lockedItem, actionModal: lockedItem, formNote: '', setFormNote: () => {}, handleModalSubmit: () => {}, handleAction: () => {} } as unknown as InlineStepFormsProps)} />)
    expect(screen.getByRole('textbox', { name: /Carrier/ })).toHaveValue('Maersk')
    expect(screen.getByRole('textbox', { name: /Carrier/ })).toHaveAttribute('readonly')
  })

  it('container rows update quantity (at least 1) and type, and can be added and removed', async () => {
    const user = userEvent.setup()
    const prev: Ctn[] = [{ type: "40'HC", qty: 2 }, { type: "20'GP", qty: 1 }]
    // The updaters read e.target.value lazily (pre-existing), so apply them during the event, as React does.
    const results: Ctn[][] = []
    const setBkContainers = vi.fn((fn: (p: Ctn[]) => Ctn[]) => { results.push(fn(prev)) })
    renderStep('booking-request', booking(), brProps({ setBkContainers, bkContainers: prev } as Partial<InlineStepFormsProps>))
    expect(screen.getByText('(3)')).toBeInTheDocument()
    const run = () => results[results.length - 1]
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Quantity, container 2' }), { target: { value: '4' } })
    expect(run()).toEqual([{ type: "40'HC", qty: 2 }, { type: "20'GP", qty: 4 }])
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Quantity, container 1' }), { target: { value: '0' } })
    expect(run()).toEqual([{ type: "40'HC", qty: 1 }, { type: "20'GP", qty: 1 }])
    await user.click(screen.getByRole('button', { name: /Type, container 1/ }))
    await user.click(screen.getByRole('option', { name: "20' RF (Reefer)" }))
    expect(run()).toEqual([{ type: "20'RF", qty: 2 }, { type: "20'GP", qty: 1 }])
    await user.click(screen.getByRole('button', { name: 'Remove container 1' }))
    expect(run()).toEqual([{ type: "20'GP", qty: 1 }])
    await user.click(screen.getByRole('button', { name: '+ Add Container' }))
    expect(run()).toEqual([...prev, { type: "20'GP", qty: 1 }])
  })

  it('BL and booking type radios set their values; Contract No and RA No exclude each other', async () => {
    const user = userEvent.setup()
    const setBkBlType = vi.fn(), setBkBookingType = vi.fn(), setBkContractNo = vi.fn(), setBkRaNumber = vi.fn(), setBkAgreedRate = vi.fn()
    const { unmount } = renderStep('booking-request', booking(), brProps({ setBkBlType, setBkBookingType, setBkContractNo, setBkRaNumber, setBkAgreedRate }))
    await user.click(screen.getByRole('radio', { name: 'Seaway Bill' }))
    expect(setBkBlType).toHaveBeenCalledWith('Seaway Bill')
    await user.click(screen.getByRole('radio', { name: 'FAK Booking' }))
    expect(setBkBookingType).toHaveBeenCalledWith('FAK')
    await user.type(screen.getByRole('textbox', { name: 'Contract No' }), 'C')
    expect(setBkContractNo).toHaveBeenCalledWith('C')
    expect(setBkRaNumber).toHaveBeenCalledWith('')
    await user.type(screen.getByRole('textbox', { name: /Agreed Rate/ }), '5')
    expect(setBkAgreedRate).toHaveBeenCalledWith('5')
    unmount()
    renderStep('booking-request', booking(), brProps({ bkContractNo: 'C', bkRaNumber: 'R' }))
    expect(screen.getByRole('textbox', { name: 'RA No' })).toBeDisabled()
    expect(screen.getByRole('textbox', { name: 'Contract No' })).toBeDisabled()
    expect(screen.getByText('A customer cannot have both Contract No and RA No. Please clear one.')).toBeInTheDocument()
  })
})

// ── Ported from master: INTTRA booking tab, Prepare Quotation and Customer Response changes ──

describe('InlineStepForms confirm-liner-booking booking method', () => {
  const cbBooking = booking({ status: 'RA Assigned', inq_id: 42 })
  const form = (values: Record<string, string>) => (k: string) => values[k] ?? ''
  const complete: Record<string, string> = {
    contactName: 'Tester', contactType: 'InformationContact', contactPhone: '+94', moveType: 'PortToPort', serviceType: 'FCL',
    placeOfReceipt: 'LKCMB', receiptIdentifierType: 'UNLOC', placeOfDelivery: 'NLRTM', deliveryIdentifierType: 'UNLOC',
    partyCount: '3', party_0_role: 'Carrier', party_0_name: 'Maersk', party_1_role: 'Booker', party_1_name: 'CL',
    party_2_role: 'Shipper', party_2_name: 'Shipper Co', party_2_inttraId: '123', party_2_chargeCount: '3',
    party_2_charge_0_type: 'OceanFreight', party_2_charge_0_term: 'Prepaid',
    party_2_charge_1_type: 'OriginTerminalHandling', party_2_charge_1_term: 'Prepaid',
    party_2_charge_2_type: 'DestinationTerminalHandling', party_2_charge_2_term: 'Collect',
    refCount: '1', ref_0_type: 'ContractNumber', ref_0_value: 'C-1',
    pkgCount: '1', pkg_0_goodsDesc: 'Tea', pkg_0_hsCode: '0902', pkg_0_weight: '100',
    eqCount: '1', eq_0_count: '1', eq_0_sizeCode: '22G1', eq_0_haulage: 'MerchantMerchant',
    legCount: '1', leg_0_stage: 'MainCarriage', leg_0_scac: 'MAEU',
  }
  const inttraProps = (over: Partial<InlineStepFormsProps> = {}): Partial<InlineStepFormsProps> => ({
    procBookingTab: 'inttra', setProcBookingTab: () => {},
    inttraField: form(complete), setInttraField: () => {},
    inttraLoading: false, inttraError: null, backendValidation: null, validationLoading: false,
    ...over,
  })

  it('the method toggle is a pressed group; manual shows the confirmation, clicking INTTRA switches tabs', async () => {
    const user = userEvent.setup()
    const setProcBookingTab = vi.fn()
    renderStep('confirm-liner-booking', cbBooking, { procBookingTab: 'manual', setProcBookingTab, linerBooked: '', setLinerBooked: () => {} })
    const group = screen.getByRole('group', { name: 'Booking method' })
    expect(within(group).getByRole('button', { name: 'Manual Booking' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(group).getByRole('button', { name: 'Manual Booking' })).toHaveClass('bg-primary', 'text-white')
    expect(screen.getByRole('button', { name: 'Confirm Liner Booking' })).toBeInTheDocument()
    await user.click(within(group).getByRole('button', { name: 'INTTRA Booking' }))
    expect(setProcBookingTab).toHaveBeenCalledWith('inttra')
  })

  it('a complete form enables Submit, which runs the shared submit', async () => {
    const user = userEvent.setup()
    const handleModalSubmit = vi.fn()
    renderStep('confirm-liner-booking', cbBooking, { ...inttraProps(), handleModalSubmit })
    expect(screen.queryByText(/Missing required fields/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirm Liner Booking' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Submit INTTRA Booking' }))
    expect(handleModalSubmit).toHaveBeenCalled()
  })

  it('missing fields and local rule errors are listed and disable Submit', () => {
    renderStep('confirm-liner-booking', cbBooking, inttraProps({ inttraField: form({ ...complete, leg_0_scac: '', eq_0_haulage: 'CarrierCarrier' }) }))
    expect(screen.getByText(/Missing required fields:/).parentElement).toHaveTextContent('Transport Leg (carrier SCAC)')
    expect(screen.getByText('Validation Errors').parentElement).toHaveTextContent('PortToPort expects MerchantMerchant; received CarrierCarrier')
    expect(screen.getByRole('button', { name: 'Submit INTTRA Booking' })).toBeDisabled()
  })

  it('a backend result that cannot be submitted disables Submit; its issues show with their source', () => {
    renderStep('confirm-liner-booking', cbBooking, inttraProps({
      backendValidation: { can_submit: false, errors: [{ severity: 'error', code: 'B', field: 'references', message: 'Contract unknown', source: 'INTTRA_GUIDE' }], warnings: [] },
      validationLoading: true,
    }))
    expect(screen.getByText('Validation Errors').parentElement).toHaveTextContent('refCountContract unknown[Backend]')
    // Port fields have their own status regions too
    expect(screen.getAllByRole('status').some(s => s.textContent?.includes('Validating with backend...'))).toBe(true)
    expect(screen.getByRole('button', { name: 'Submit INTTRA Booking' })).toBeDisabled()
  })

  it('while submitting the button stays enabled and busy', () => {
    renderStep('confirm-liner-booking', cbBooking, inttraProps({ inttraLoading: true }))
    const submit = screen.getByRole('button', { name: 'Submitting...' })
    expect(submit).toBeEnabled()
    expect(submit).toHaveAttribute('aria-busy', 'true')
  })

  it('the submit error banner lists parsed issues, or shows plain text', () => {
    const issues = { detail: { issues: [
      { severity: 'error', code: 'X', field: 'equipments[0].haulage.arrangement', message: 'Haulage wrong', source: 'INTTRA_GUIDE' },
      { severity: 'warning', code: 'Y', field: '', message: 'Check charges', source: 'INTTRA_GUIDE' },
    ] } }
    const { unmount } = renderStep('confirm-liner-booking', cbBooking, inttraProps({ inttraError: `POST validate failed: 422 - ${JSON.stringify(issues)}` }))
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Booking validation failed (1 error)')
    expect(alert).toHaveTextContent('eq_0_haulageHaulage wrong')
    expect(screen.getByText('1 warning').parentElement).toHaveTextContent('Check charges')
    unmount()
    renderStep('confirm-liner-booking', cbBooking, inttraProps({ inttraError: 'Server error (500)' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Server error (500)')
  })

  it('changing the move type sets every equipment haulage; Add Leg appends a leg', async () => {
    const user = userEvent.setup()
    const setInttraField = vi.fn()
    renderStep('confirm-liner-booking', cbBooking, inttraProps({ setInttraField }))
    await user.click(screen.getByRole('button', { name: /Move Type/ }))
    await user.click(screen.getByRole('option', { name: 'Door to Door' }))
    expect(setInttraField).toHaveBeenCalledWith('moveType', 'DoorToDoor')
    expect(setInttraField).toHaveBeenCalledWith('eq_0_haulage', 'CarrierCarrier')
    setInttraField.mockClear()
    await user.click(screen.getByRole('button', { name: 'Add Leg' }))
    expect(setInttraField).toHaveBeenCalledWith('legCount', '2')
    expect(setInttraField).toHaveBeenCalledWith('leg_1_stage', 'MainCarriage')
  })

  it('every control in a party card is labelled; Remove removes that party', async () => {
    const user = userEvent.setup()
    const setInttraField = vi.fn()
    renderStep('confirm-liner-booking', cbBooking, inttraProps({ setInttraField }))
    const shipper = screen.getByRole('region', { name: 'Party 3' })
    expect(within(shipper).getByRole('textbox', { name: /INTTRA Company ID/ })).toHaveValue('123')
    expect(within(shipper).getByRole('button', { name: /Charge 3 payment term/ })).toHaveTextContent('Collect')
    await user.click(within(shipper).getByRole('button', { name: 'Remove party 3' }))
    expect(setInttraField).toHaveBeenCalledWith('partyCount', '2')
  })
  it('the Carrier party picks a liner from the list (name, SCAC alias, main leg SCAC); Forwarder fills our forwarder', async () => {
    const user = userEvent.setup()
    const setInttraField = vi.fn()
    const linerList = [
      { lin_id: 1, name: 'Maersk', scac: 'MAEU', is_on_intra: true, has_portal: false },
      { lin_id: 2, name: 'MSC', scac: 'mscu', is_on_intra: true, has_portal: false },
    ]
    renderStep('confirm-liner-booking', cbBooking, inttraProps({ setInttraField, linerList }))
    const carrierParty = screen.getByRole('region', { name: 'Party 1' })
    expect(within(carrierParty).queryByRole('textbox', { name: /^Name/ })).not.toBeInTheDocument()
    // The liner Select is labelled Carrier and shows the picked liner
    const carrier = within(carrierParty).getByRole('button', { name: 'Maersk – MAEU Carrier' })
    expect(carrier).toHaveTextContent('Maersk – MAEU')
    await user.click(carrier)
    await user.click(screen.getByRole('option', { name: 'MSC – mscu' }))
    expect(setInttraField).toHaveBeenCalledWith('party_0_name', 'MSC')
    expect(setInttraField).toHaveBeenCalledWith('party_0_alias', 'MSCU')
    expect(setInttraField).toHaveBeenCalledWith('leg_0_scac', 'MSCU')

    setInttraField.mockClear()
    const booker = screen.getByRole('region', { name: 'Party 2' })
    expect(within(booker).getByRole('textbox', { name: /^Name/ })).toHaveValue('CL')
    await user.click(within(booker).getByRole('button', { name: /Role/ }))
    await user.click(screen.getByRole('option', { name: 'Forwarder' }))
    expect(setInttraField).toHaveBeenCalledWith('party_1_role', 'Forwarder')
    expect(setInttraField).toHaveBeenCalledWith('party_1_name', INTTRA_CLS_COMPANY.name)
    expect(setInttraField).toHaveBeenCalledWith('party_1_inttraId', INTTRA_CLS_COMPANY.companyId)
  })
})

describe('InlineStepForms prepare-quotation (ported changes)', () => {
  const inquiry = { id: 'INQ-1', inq_id: 7, customer_name: 'TEST-AUDIT-FIX (delete me)', origin: 'LKCMB', destination: 'DEHAM',
    containers: [{ quantity: 2, containerType: '20GP' }, { quantity: 1, containerType: '40HC' }] }
  const rateRequest = { options: [
    { option_id: 1, rate_type: 'fak_rates', rate: { rate: 100, currency: 'USD', container_type: '20GP' } },
    { option_id: 2, rate_type: 'fak_rates', rate: { rate: 200, currency: 'USD', container_type: '40HC' } },
  ] }
  const renderPq = (props: Partial<InlineStepFormsProps>) => {
    const pqItem: WorkspaceItem = { ...item, actionKind: 'prepare-quotation', sourceData: { inquiry, container: inquiry.containers[0], rateRequest } }
    return render(
      <InlineStepForms
        {...({
          selectedItem: pqItem, actionModal: pqItem, handleAction: () => {}, handleModalSubmit: () => {},
          selectedRateOptionIds: new Set([1, 2]), setSelectedRateOptionIds: () => {}, bestRateOptionId: 1, setBestRateOptionId: () => {},
          optionOverrides: { 1: { margin: 10, isPercentage: true, remark: '', enabledSurchargeIds: [], additionalCharges: [] }, 2: { margin: 5, isPercentage: false, remark: '', enabledSurchargeIds: [], additionalCharges: [] } },
          setOptionOverrides: () => {}, globalAdditionalCharges: [], setGlobalAdditionalCharges: () => {},
          quotationContent: '', setQuotationContent: () => {}, quoteCopied: false, setQuoteCopied: () => {},
          formNote: '', setFormNote: () => {}, linerList: [], activeEmployee: { id: 1, name: 'Tester' },
          ...props,
        } as unknown as InlineStepFormsProps)}
      />,
    )
  }

  it('the cargo row lists every container line and each option shows its container type', () => {
    renderPq({})
    expect(screen.getByText('2× 20GP, 1× 40HC')).toBeInTheDocument()
    expect(screen.getByText('CONTAINER TYPE')).toBeInTheDocument()
    expect(screen.getByText('40HC')).toBeInTheDocument()
    // Each base rate shows with its own currency
    expect(screen.getByText('USD 100.00')).toBeInTheDocument()
    expect(screen.getByText('USD 200.00')).toBeInTheDocument()
  })

  it('typing a final amount sets the margin that gives it (percentage or flat)', () => {
    const setOptionOverrides = vi.fn()
    renderPq({ setOptionOverrides })
    const pct = screen.getAllByRole('spinbutton', { name: /^Final amount/ })[0]
    expect(pct).toHaveValue(110)
    fireEvent.change(pct, { target: { value: '150' } })
    expect(pct).toHaveValue(150)
    expect(setOptionOverrides.mock.calls.at(-1)![0]({})).toEqual({ 1: { margin: 50, isPercentage: true, remark: '', enabledSurchargeIds: [], additionalCharges: [] } })
    const flat = screen.getAllByRole('spinbutton', { name: /^Final amount/ })[1]
    fireEvent.change(flat, { target: { value: '230' } })
    expect(setOptionOverrides.mock.calls.at(-1)![0]({})).toEqual({ 2: { margin: 30, isPercentage: false, remark: '', enabledSurchargeIds: [], additionalCharges: [] } })
  })

  it('Save Quotation needs a selected option that is listed', () => {
    const { unmount } = renderPq({ selectedRateOptionIds: new Set([99]) })
    expect(screen.getByRole('button', { name: 'Save Quotation' })).toBeDisabled()
    unmount()
    renderPq({ selectedRateOptionIds: new Set([2]) })
    expect(screen.getByRole('button', { name: 'Save Quotation' })).toBeEnabled()
  })
})

describe('InlineStepForms customer-response option details (ported)', () => {
  it('shows the rate type, the sent currency and the ETD of each option', () => {
    render(
      <InlineStepForms
        {...({
          selectedItem: item, actionModal: item, customerDecision: 'accepted', setCustomerDecision: () => {},
          quotationOptions: [{ option_id: 1, rate_id: 5, cont_id: 10, vessel: 'MSC ANNA', voyage: '12E', final_amt: 1500, amt: 1400,
            option_currency: 'EUR', rate_type: 'fak_rates', vessel_etd: '2026-12-10', liner_name: 'MSC', container_type: '20GP', com_type: 'General cargo' }],
          quotationOptionsLoading: false, acceptedOptionIds: {}, setAcceptedOptionIds: () => {},
          formNote: '', setFormNote: () => {}, handleModalSubmit: () => {}, handleAction: () => {},
        } as unknown as InlineStepFormsProps)}
      />,
    )
    const option = screen.getByRole('row', { name: /MSC ANNA \/ 12E/ })
    expect(within(option).getByText('FAK')).toBeInTheDocument()
    expect(within(option).getByRole('radio')).toBeEnabled()
    expect(screen.getByText('General cargo')).toBeInTheDocument()
    expect(option).toHaveTextContent('EUR 1,500.00')
    expect(option).toHaveTextContent('10 Dec 2026')
  })
})
