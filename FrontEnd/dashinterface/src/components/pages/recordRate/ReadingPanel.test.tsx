import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { RateUploadStatus } from '../../../api'
import { ReadingPanel } from './ReadingPanel'

const job = (over: Partial<RateUploadStatus> = {}): RateUploadStatus => ({
  upload_id: 7, lin_id: 52, filename: 'ONE July.xlsx', status: 'processing', progress: {}, error: null, stale: false,
  created_at: '', approved_at: null, ...over,
})

function renderPanel(status: RateUploadStatus) {
  const onRetry = vi.fn()
  const onDiscard = vi.fn()
  render(<ReadingPanel job={status} carrierName="ONE" onRetry={onRetry} onDiscard={onDiscard} />)
  return { onRetry, onDiscard, user: userEvent.setup({ delay: null }) }
}

describe('ReadingPanel', () => {
  it('asks to wait while the AI reads, with the sheet it is on and a bar', () => {
    renderPanel(job({ progress: { stage: 'reading', sheets_done: 5, sheets_total: 10 } }))
    const panel = screen.getByRole('status')
    expect(panel).toHaveTextContent('The AI is reading your file. Please wait…')
    expect(panel).toHaveTextContent('Sheet 6 of 10 · usually about 2 minutes · you can leave this page and come back')
    expect(panel).toHaveTextContent('ONE July.xlsx · ONE')
    const bar = screen.getByRole('progressbar', { name: 'Sheets read' })
    expect(bar).toHaveAttribute('aria-valuenow', '5')
    expect(bar).toHaveAttribute('aria-valuemax', '10')
  })

  it('says it is opening the file before the number of sheets is known, with a bar that has no value', () => {
    renderPanel(job({ status: 'queued' }))
    expect(screen.getByRole('status')).toHaveTextContent('Opening the file… · usually about 2 minutes')
    expect(screen.getByRole('progressbar', { name: 'Sheets read' })).not.toHaveAttribute('aria-valuenow')
  })

  it('offers to try again when reading stopped because the server restarted', async () => {
    const { user, onRetry } = renderPanel(job({ stale: true, progress: { sheets_done: 3, sheets_total: 10 } }))
    expect(screen.getByRole('status')).toHaveTextContent('Reading stopped because the server restarted.')
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('says why the AI could not read the file, and offers to try again or discard it', async () => {
    const { user, onRetry, onDiscard } = renderPanel(job({ status: 'failed', error: { message: 'The file is password protected' } }))
    expect(screen.getByText('The AI could not read this file.')).toBeInTheDocument()
    expect(screen.getByText('The file is password protected')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await user.click(screen.getByRole('button', { name: 'Discard' }))
    expect(onRetry).toHaveBeenCalled()
    expect(onDiscard).toHaveBeenCalled()
  })

  it('shows the server\'s message about the AI service as written, with what to do', () => {
    const message = 'The AI service (OpenAI) has run out of credit, so the file could not be read. Ask your admin to top up the OpenAI account, then press Try again.'
    renderPanel(job({ status: 'failed', error: { error: 'ai_out_of_credit', message } }))
    expect(screen.getByText(message)).toBeInTheDocument()
  })

  it('offers only Discard when the file itself could not be opened, since reading it again cannot help', () => {
    renderPanel(job({ status: 'failed', error: { error: 'file_unreadable', message: 'This Excel file could not be opened.' } }))
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Discard' })).toBeInTheDocument()
  })
})
