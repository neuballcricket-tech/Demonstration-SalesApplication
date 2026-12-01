import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

const customersFile = vi.hoisted(() => {
  let arrive = () => {}
  const arrived = new Promise<void>(resolve => { arrive = resolve })
  return { arrive, arrived }
})

vi.mock('./components/pages/Workspace', async () => {
  const { useState } = await import('react')
  interface Props { initialStep?: string; onStartRateCheck: (inquiry: object, container: undefined, variant: string) => void }
  return {
    default: function Workspace({ initialStep, onStartRateCheck }: Props) {
      const [step] = useState(initialStep ?? 'first') // read once, as the real page does
      return (
        <>
          <input aria-label="Workspace note" />
          <p>Step: {step}</p>
          <button onClick={() => onStartRateCheck({ id: '1' }, undefined, 'cs-sales')}>Check rates</button>
        </>
      )
    },
  }
})
vi.mock('./components/pages/RateCheck', () => ({
  default: ({ onGoToQuotations }: { onGoToQuotations: () => void }) => <button onClick={onGoToQuotations}>Proceed</button>,
}))
vi.mock('./components/pages/Customers', async () => {
  await customersFile.arrived
  return { default: () => <p>Customers page</p> }
})
vi.mock('./components/pages/Dashboard', () => { throw new Error('file not found') })

describe('App page loading', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } })))
    sessionStorage.setItem('loggedInEmployeeId', '9')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    sessionStorage.clear()
  })
  const menuItem = (name: string) => screen.getByRole('button', { name })

  it('shows a loading state until a page has arrived, and unmounts the page being left', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.type(await screen.findByRole('textbox', { name: 'Workspace note' }), 'draft')

    await user.click(menuItem('Customers'))
    expect(screen.getByText('Loading…')).toBeInTheDocument()
    expect(screen.queryByLabelText('Workspace note')).not.toBeInTheDocument()
    expect(menuItem('Customers')).toHaveFocus()

    // Back before it arrived: a fresh page, as on every other switch
    await user.click(menuItem('Workspace'))
    expect(screen.getByRole('textbox', { name: 'Workspace note' })).toHaveValue('')

    await user.click(menuItem('Customers'))
    customersFile.arrive()
    expect(await screen.findByText('Customers page')).toBeInTheDocument()
    expect(menuItem('Customers')).toHaveFocus()
  })

  it('keeps the menu usable when a page file cannot be fetched', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const user = userEvent.setup()
    render(<App />)
    await screen.findByRole('textbox', { name: 'Workspace note' })

    await user.click(menuItem('Dashboard'))
    expect(await screen.findByRole('alert')).toHaveTextContent('This page could not be loaded.')
    expect(consoleError.mock.calls).toEqual([['Page load failed:', expect.any(Error)]])
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()

    await user.click(menuItem('Workspace'))
    expect(screen.getByRole('textbox', { name: 'Workspace note' })).toBeInTheDocument()
  })

  it('opens Workspace on the quotation step after a rate check, once', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(await screen.findByText('Step: first')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Check rates' }))
    await user.click(await screen.findByRole('button', { name: 'Proceed' }))
    expect(screen.getByText('Step: sales-prep-quote')).toBeInTheDocument()

    await user.click(menuItem('Customers'))
    await user.click(menuItem('Workspace'))
    expect(screen.getByText('Step: first')).toBeInTheDocument()
  })
})
