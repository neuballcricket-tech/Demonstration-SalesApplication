import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Toast } from './Toast'

describe('Toast', () => {
  it('keeps the status region in the top layer when there is no toast', () => {
    const { container } = render(<Toast toast={null} onDismiss={() => {}} />)
    const layer = container.firstElementChild!
    expect(layer).toHaveAttribute('data-react-aria-top-layer', 'true')
    expect(layer).toHaveClass('fixed', 'z-(--z-toast)', 'print:hidden')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows a message in the polite status region, without a Dismiss button', () => {
    render(<Toast toast={{ message: 'Inquiry created for Acme' }} onDismiss={() => {}} />)
    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('aria-live', 'polite')
    expect(status).toHaveTextContent('Inquiry created for Acme')
    expect(status.firstElementChild).toHaveClass('bg-primary-strong', 'text-white')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument()
  })

  it('runs the action and closes when the action is clicked', async () => {
    const onClick = vi.fn()
    const onDismiss = vi.fn()
    render(<Toast toast={{ message: 'Booking created', action: { label: 'Open booking', onClick } }} onDismiss={onDismiss} />)
    const action = screen.getByRole('button', { name: /Open booking/ })
    expect(action).toHaveAttribute('type', 'button')
    expect(action).toHaveClass('text-accent-on-dark')
    await userEvent.click(action)
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('shows an error in the alert region with danger colours and a Dismiss button', async () => {
    const onDismiss = vi.fn()
    render(<Toast toast={{ message: 'Failed to save inquiry', isError: true }} onDismiss={onDismiss} />)
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Failed to save inquiry')
    expect(alert.firstElementChild).toHaveClass('border', 'border-danger-line', 'bg-danger-bg', 'text-danger')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()

    const dismiss = screen.getByRole('button', { name: 'Dismiss' })
    expect(dismiss).toHaveAttribute('type', 'button')
    expect(dismiss.querySelector('svg')).toHaveAttribute('width', '14')
    await userEvent.click(dismiss)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('keeps an action readable on the light error background', () => {
    render(<Toast toast={{ message: 'Upload failed', isError: true, action: { label: 'Retry', onClick: () => {} } }} onDismiss={() => {}} />)
    expect(screen.getByRole('button', { name: /Retry/ })).toHaveClass('text-primary')
  })

  it('does not take focus when a button is pressed', async () => {
    render(
      <>
        <input aria-label="Draft" />
        <Toast toast={{ message: 'Save failed', isError: true, action: { label: 'Go to notes', onClick: () => {} } }} onDismiss={() => {}} />
      </>,
    )
    const draft = screen.getByRole('textbox', { name: 'Draft' })
    await userEvent.click(draft)
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(draft).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: /Go to notes/ }))
    expect(draft).toHaveFocus()
  })
})
