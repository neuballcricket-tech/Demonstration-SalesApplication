import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RoleContext, type RoleContextValue } from '../../RoleContext'
import type { Customer } from '../../types'
import KYCForm from './KYCForm'

const api = vi.hoisted(() => ({ apiSendKyc: vi.fn() }))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

const customer = (id: string, name: string): Customer => ({
  id, name, location: '', tier: 'Regular', payment_terms: 'Pay Upfront', blacklisted: false, credit_hold: false, min_margin_pct: 0,
})
// The backend list can repeat a name; the suggestion list shows it once
const CUSTOMERS = [customer('1', 'Acme Exports Ltd'), customer('2', 'Global Trading Co'), customer('3', 'Acme Exports Ltd')]

const roleWith = (perms: string[]) => ({
  activeEmployee: { id: 9, name: 'IT-AD', role: 'Admin' },
  activeRole: 'Admin',
  hasPermission: (p: string) => perms.includes(p),
  canAccessPage: () => true,
} as unknown as RoleContextValue)

function renderPage(perms = ['kyc:send', 'kyc:verify']) {
  const onFlash = vi.fn()
  render(
    <I18nProvider locale="en-GB">
      <RoleContext.Provider value={roleWith(perms)}>
        <KYCForm customers={CUSTOMERS} onFlash={onFlash} />
      </RoleContext.Provider>
    </I18nProvider>,
  )
  return { user: userEvent.setup({ delay: null }), onFlash }
}

const deferred = <T,>() => {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

beforeEach(() => api.apiSendKyc.mockReset())

describe('KYC Form send card', () => {
  it('picks a customer from the suggestions, sends once on a double click, and clears on success', async () => {
    const { user, onFlash } = renderPage()
    const send = screen.getByRole('button', { name: 'Send KYC' })
    expect(send).toBeDisabled()

    const name = screen.getByRole('combobox', { name: 'Customer Name' })
    await user.type(name, 'acm')
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Acme Exports Ltd'])
    await user.click(screen.getByRole('option', { name: 'Acme Exports Ltd' }))
    expect(name).toHaveValue('Acme Exports Ltd')

    const email = screen.getByRole('textbox', { name: 'Recipient Email' })
    await user.type(email, 'ops')
    expect(send).toBeDisabled()
    await user.type(email, '@acme.test')
    expect(send).toBeEnabled()

    const pending = deferred<{ success: boolean; message: string }>()
    api.apiSendKyc.mockReturnValue(pending.promise)
    await user.dblClick(send)
    expect(api.apiSendKyc).toHaveBeenCalledTimes(1)
    expect(api.apiSendKyc).toHaveBeenCalledWith({ customer_name: 'Acme Exports Ltd', recipient_email: 'ops@acme.test' })
    const busy = screen.getByRole('button', { name: 'Sending...' })
    expect(busy).toHaveAttribute('aria-busy', 'true')
    expect(busy).toBeEnabled()

    pending.resolve({ success: true, message: 'ok' })
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('KYC form sent to ops@acme.test'))
    expect(name).toHaveValue('')
    expect(email).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Send KYC' })).toBeDisabled()
  })

  it('keeps a custom name, ignores a repeat Enter while sending, keeps focus, and flashes failures', async () => {
    const { user, onFlash } = renderPage()
    await user.type(screen.getByRole('combobox', { name: 'Customer Name' }), 'New Client Pvt')
    await user.type(screen.getByRole('textbox', { name: 'Recipient Email' }), 'a@b.test')

    const pending = deferred<{ success: boolean; message: string }>()
    api.apiSendKyc.mockReturnValueOnce(pending.promise)
    const send = screen.getByRole('button', { name: 'Send KYC' })
    send.focus()
    await user.keyboard('{Enter}')
    await user.keyboard('{Enter}')
    expect(api.apiSendKyc).toHaveBeenCalledTimes(1)
    expect(api.apiSendKyc).toHaveBeenCalledWith({ customer_name: 'New Client Pvt', recipient_email: 'a@b.test' })
    expect(send).toHaveFocus()

    pending.reject(new Error('network'))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Failed to send KYC - check backend connection'))
    expect(send).toHaveFocus()
    expect(screen.getByRole('combobox', { name: 'Customer Name' })).toHaveValue('New Client Pvt')

    api.apiSendKyc.mockResolvedValueOnce({ success: false, message: 'Invalid address' })
    await user.keyboard(' ')
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Failed to send KYC: Invalid address'))
  })

  it('Verify KYC flashes the clearance message, and the print button opens the print dialog', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    const { user, onFlash } = renderPage()
    await user.click(screen.getByRole('button', { name: 'Verify KYC' }))
    expect(onFlash).toHaveBeenCalledWith('KYC verified - customer cleared for quotation')
    screen.getByRole('button', { name: 'Print / Save as PDF' }).focus()
    await user.keyboard('{Enter}')
    expect(print).toHaveBeenCalledTimes(1)
    print.mockRestore()
  })

  it('without the KYC permissions Send stays locked and Verify is hidden', async () => {
    const { user } = renderPage([])
    await user.type(screen.getByRole('textbox', { name: 'Recipient Email' }), 'ops@acme.test')
    await user.type(screen.getByRole('combobox', { name: 'Customer Name' }), 'Acme Exports Ltd')
    await user.keyboard('{Escape}')
    const send = screen.getByRole('button', { name: 'Send KYC' })
    expect(send).toBeDisabled()
    expect(send).toHaveAttribute('title', 'Restricted - requires CS role')
    expect(screen.queryByRole('button', { name: 'Verify KYC' })).not.toBeInTheDocument()
    expect(api.apiSendKyc).not.toHaveBeenCalled()
  })
})

describe('KYC Form printable sheet', () => {
  it('keeps the company declaration and every section', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'Know Your Customer (KYC) Form' })).toBeInTheDocument()
    for (const s of ['Section A - Company Information', 'Section B - Trade Details', 'Section C - Required Documents', 'Section D - Declaration & Signature']) {
      expect(screen.getByRole('heading', { name: s })).toBeInTheDocument()
    }
    expect(screen.getByText(/ABC Logistics \(Pvt\) Ltd reserves the right/)).toBeInTheDocument()
    expect(screen.getByText('ABC Logistics (Pvt) Ltd - Confidential')).toBeInTheDocument()
  })
})
