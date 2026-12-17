import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssistantAction } from '../../../api/assistant'
import { flag, MSC_ROWS, review, reviewRow } from '../../../test/rateUploadReview'
import ActionCard from './ActionCard'

const api = vi.hoisted(() => ({
  apiGetRateUpload: vi.fn(), apiGetRateUploadReview: vi.fn(), apiGetTradeLanes: vi.fn(), apiPatchUploadSheet: vi.fn(),
}))
vi.mock('../../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../api')>()), ...api }))

const MESSAGE = 'Please save these MSC tariff rates.\nColombo (LKCMB) to Jebel Ali (AEJEA): 20GP USD 620, 40HC USD 980'

const rateAction = (over: Partial<AssistantAction> = {}): AssistantAction => ({
  action_id: 3, conv_id: 1, tool_name: 'submit_rate_text', status: 'proposed', result: null, error: null, expires_at: '',
  args: { lin_id: 45, rate_type: 'tariff', text: MESSAGE },
  preview: { title: 'Save rates to Rate List', upload_id: 7, note: 'Confirm saves these rates to the Rate List.',
    fields: [{ label: 'Carrier', value: 'MSC' }, { label: 'Rate type', value: 'Tariff' }] },
  ...over,
})

function renderCard(action: AssistantAction, problem?: string) {
  const onConfirm = vi.fn()
  render(
    <MemoryRouter>
      <ActionCard action={action} deciding={false} problem={problem} onConfirm={onConfirm} onReject={vi.fn()} />
    </MemoryRouter>,
  )
  return { onConfirm, user: userEvent.setup({ delay: null }) }
}

const status = (s: string) => ({ upload_id: 7, lin_id: 45, filename: 'pasted-text.txt', source_kind: 'text', status: s,
  progress: { stage: 'reading text' }, error: null, stale: false, created_at: '', approved_at: null })

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.apiGetTradeLanes.mockResolvedValue([{ trln_id: 4, trln_name: 'ISC - Middle East' }])
})

describe('ActionCard for pasted rates', () => {
  it('waits for the AI to read the rates before Confirm', async () => {
    api.apiGetRateUpload.mockResolvedValue(status('processing'))
    renderCard(rateAction())
    expect(await screen.findByText('Reading the rates...')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
  })

  it('shows the rates as they will be saved, without repeating the message', async () => {
    api.apiGetRateUpload.mockResolvedValue(status('review'))
    api.apiGetRateUploadReview.mockResolvedValue(review())
    const { user, onConfirm } = renderCard(rateAction())
    const grid = await screen.findByRole('table', { name: 'Rates on Pasted text' })
    expect(within(grid).getAllByRole('row')).toHaveLength(4)
    expect(within(grid).getByRole('button', { name: 'Colombo to Jebel Ali, 40HC: 980' })).toHaveTextContent('▲ 80')
    expect(screen.getByText('MSC · Tariff rates')).toBeInTheDocument()
    expect(screen.getByText('14 Dec 2026 → 15 Jan 2027')).toBeInTheDocument()
    expect(screen.getByText('4 new rates: no earlier rate on the route')).toBeInTheDocument()
    expect(screen.queryByText(/Please save these/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(onConfirm).toHaveBeenCalled()
  })

  it('keeps Confirm off while a rate has a problem, and links to the full review', async () => {
    api.apiGetRateUpload.mockResolvedValue(status('review'))
    api.apiGetRateUploadReview.mockResolvedValue(review({ rows: [...MSC_ROWS, reviewRow({ row_id: 6, destination_text: 'Felixstowe',
      destination: 'GBFXT', has_issue: true, flags: [flag('validity_missing', 'block', null, 'No validity dates')] })] }))
    renderCard(rateAction())
    expect(await screen.findByText('1 issue to check in the review before saving.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the review' })).toHaveAttribute('href', '/record-rate?upload=7')
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
  })

  it('keeps Confirm off for a check the user has not seen, such as conflicting dates (the chat will not confirm it)', async () => {
    api.apiGetRateUpload.mockResolvedValue(status('review'))
    api.apiGetRateUploadReview.mockResolvedValue(review({ rows: [...MSC_ROWS.slice(1), reviewRow({ has_issue: true,
      flags: [flag('validity_conflict', 'confirm', null, 'The dates in the message disagree')] })] }))
    renderCard(rateAction())
    expect(await screen.findByText('1 issue to check in the review before saving.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
  })

  it('says when the rates could not be read', async () => {
    api.apiGetRateUpload.mockResolvedValue({ ...status('failed'), error: { message: 'No rates found in the text' } })
    renderCard(rateAction())
    expect(await screen.findByText('Could not read the rates: No rates found in the text')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
  })

  it('says plainly when the message held no rates, without empty terms or a trade lane', async () => {
    api.apiGetRateUpload.mockResolvedValue(status('review'))
    api.apiGetRateUploadReview.mockResolvedValue(review({ rows: [] }))
    renderCard(rateAction())
    expect(await screen.findByText('No rates were found in the message. Reject this card and paste the rates again.')).toBeInTheDocument()
    expect(screen.queryByText('varies')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Trade lane')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
  })

  it('reports what was saved', () => {
    renderCard(rateAction({ status: 'executed', result: { upload_id: 7, inserted: 4, updated: 1, unchanged: 0, trimmed: 1 } }))
    expect(screen.getByRole('status')).toHaveTextContent('Saved to the Rate List: 4 new, 1 updated, 0 unchanged.')
    expect(api.apiGetRateUpload).not.toHaveBeenCalled()
  })

  it('shows an older card without rates as before', () => {
    renderCard(rateAction({ preview: { title: 'Send rates to review', fields: [{ label: 'Carrier', value: 'MSC' }] } }))
    expect(screen.getByText('Carrier')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled()
  })
})
