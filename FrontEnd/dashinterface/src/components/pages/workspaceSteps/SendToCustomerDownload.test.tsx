import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import InlineStepForms, { type InlineStepFormsProps } from './InlineStepForms'
import type { WorkspaceItem } from './types'
import { apiGetQuotationFile } from '../../../api'

vi.mock('html2pdf.js', () => ({ default: vi.fn() }))
vi.mock('../../../api', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../api')>()),
  apiGetQuotationFile: vi.fn(),
}))

const item: WorkspaceItem = {
  type: 'inquiry',
  refId: '7',
  customerName: 'Test Customer',
  title: 'Send quote',
  subtitle: '',
  urgentFlag: false,
  createdAt: '',
  previousContext: null,
  actionLabel: 'Send Quote',
  actionKind: 'send-to-customer',
  sourceData: { inquiry: { inq_id: 7, id: 'INQ-7', customer_name: 'Test Customer' } },
}

const renderSendQuote = (onFlash: (msg: string) => void) =>
  render(
    <InlineStepForms
      {...({
        selectedItem: item,
        actionModal: item,
        handleAction: () => {},
        handleModalSubmit: () => {},
        onFlash,
        quotationContent: '',
        unsentQuotations: [],
        lastQuotationId: 5,
        sendMethod: 'email',
        setSendMethod: () => {},
        emailConfirmed: false,
        setEmailConfirmed: () => {},
        waConfirmed: false,
        setWaConfirmed: () => {},
        draftCollapsed: true,
        setDraftCollapsed: () => {},
        customerContactEmail: 'buyer@example.com',
        setCustomerContactEmail: () => {},
        customerContactPhone: '',
        setCustomerContactPhone: () => {},
        formNote: '',
        setFormNote: () => {},
      } as unknown as InlineStepFormsProps)}
    />,
  )

describe('Send Quote PDF download', () => {
  afterEach(() => vi.restoreAllMocks())

  it('opens the download link the backend returns', async () => {
    vi.mocked(apiGetQuotationFile).mockResolvedValue({ quote_id: 5, download_url: 'https://files.example/q5.pdf' })
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const onFlash = vi.fn()
    renderSendQuote(onFlash)
    await userEvent.click(screen.getByRole('button', { name: 'Download Quotation PDF' }))
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://files.example/q5.pdf', '_blank'))
    expect(await screen.findByRole('button', { name: 'Downloaded - attach to email' })).toBeInTheDocument()
    expect(onFlash).not.toHaveBeenCalled()
  })

  // The backend returns download_url: null when signing the file link fails (backend review, 3 Dec, question 16)
  it('shows an error and does not mark the PDF downloaded when the link is empty', async () => {
    vi.mocked(apiGetQuotationFile).mockResolvedValue({ quote_id: 5, download_url: null })
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const onFlash = vi.fn()
    renderSendQuote(onFlash)
    await userEvent.click(screen.getByRole('button', { name: 'Download Quotation PDF' }))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Could not get a download link for the quotation file. Please try again.'))
    expect(open).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Download Quotation PDF' })).toBeInTheDocument()
  })
})
