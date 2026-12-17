import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ReleaseMessage from './ReleaseMessage'

const DRAFT = 'Dear Jane,\n\nBooking no.: MSCU123\nETD: 20 Dec 2026'

// user-event puts its own clipboard on navigator when set up, so the test's clipboard goes in after it
const setClipboard = (clipboard: unknown) =>
  Object.defineProperty(window.navigator, 'clipboard', { value: clipboard, configurable: true })

afterEach(() => vi.restoreAllMocks())

describe('ReleaseMessage', () => {
  it('shows the draft in an editable box and says nothing is sent', () => {
    render(<ReleaseMessage bookingId={1} message={DRAFT} />)
    expect(screen.getByRole('textbox', { name: 'Release message for booking 1' })).toHaveValue(DRAFT)
    expect(screen.getByText(/Nothing is sent from here/)).toBeInTheDocument()
  })

  it('copies the edited text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    const user = userEvent.setup({ delay: null })
    setClipboard({ writeText })
    render(<ReleaseMessage bookingId={1} message={DRAFT} />)
    const box = screen.getByRole('textbox', { name: 'Release message for booking 1' })
    await user.type(box, '\nThanks')
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(writeText).toHaveBeenCalledWith(`${DRAFT}\nThanks`)
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument()
  })

  it('falls back when copying is not allowed', async () => {
    const user = userEvent.setup({ delay: null })
    setClipboard(undefined)
    render(<ReleaseMessage bookingId={1} message={DRAFT} />)
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(screen.getByRole('status')).toHaveTextContent('Copying is not allowed here. Select the text and copy it.')
  })
})
