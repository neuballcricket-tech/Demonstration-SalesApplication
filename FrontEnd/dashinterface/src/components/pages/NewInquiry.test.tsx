import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LinerRecord } from '../../types'
import NewInquiry from './NewInquiry'

const api = vi.hoisted(() => ({ apiValidatePort: vi.fn(), apiGetLiners: vi.fn() }))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

type User = ReturnType<typeof userEvent.setup>

const LINERS = [{ lin_id: 2, name: 'MSC', scac: 'MSCU', is_on_intra: true, has_portal: false }] as LinerRecord[]

function renderForm() {
  const onCreateInquiry = vi.fn().mockResolvedValue({})
  render(
    <I18nProvider locale="en-GB">
      <NewInquiry
        clientList={[]}
        contactPersonList={[]}
        linerList={LINERS}
        activeEmployee={{ id: 9, name: 'IT-AD' }}
        onCreateInquiry={onCreateInquiry}
        onFlash={vi.fn()}
        onGoBack={vi.fn()}
      />
    </I18nProvider>,
  )
  return { onCreateInquiry, user: userEvent.setup({ delay: null }) }
}

// Enter checks the port with the backend (mocked), which commits it
const typePort = async (user: User, name: 'Origin' | 'Destination', code: string) => {
  const input = screen.getByRole('combobox', { name })
  await user.clear(input)
  await user.type(input, `${code}{Enter}`)
  await waitFor(() => expect(input).toHaveValue(code))
  await user.keyboard('{Escape}')
}

beforeEach(() => {
  api.apiGetLiners.mockReset()
  api.apiValidatePort.mockReset().mockImplementation(async (q: string) => ({
    status: 'valid', port: { port_code: q.toUpperCase(), port_name: q.toUpperCase(), country: '', country_code: '' },
  }))
})

describe('NewInquiry', () => {
  it('needs a customer, an origin and a destination before it can be saved', async () => {
    const { user } = renderForm()
    const save = screen.getByRole('button', { name: 'Save Inquiry' })
    expect(save).toBeDisabled()
    await user.type(screen.getByRole('combobox', { name: 'Customer' }), 'Acme Exports')
    expect(save).toBeDisabled()
    await typePort(user, 'Origin', 'LKCMB')
    expect(save).toBeDisabled()
    await typePort(user, 'Destination', 'DEHAM')
    expect(save).toBeEnabled()
  })

  it('blocks a destination equal to the origin, with an error on the field', async () => {
    const { user } = renderForm()
    await user.type(screen.getByRole('combobox', { name: 'Customer' }), 'Acme Exports')
    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'LKCMB')
    const destination = screen.getByRole('combobox', { name: 'Destination' })
    expect(screen.getByText('Destination must differ from origin.')).toBeInTheDocument()
    expect(destination).toHaveAttribute('aria-invalid', 'true')
    expect(destination).toHaveAccessibleDescription(/Destination must differ from origin\./)
    expect(screen.getByRole('button', { name: 'Save Inquiry' })).toBeDisabled()

    await typePort(user, 'Destination', 'DEHAM')
    expect(screen.queryByText('Destination must differ from origin.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save Inquiry' })).toBeEnabled()
  })

  it('saves the route and defaults the SBU to Ocean Exports, using the liners it is given', async () => {
    const { user, onCreateInquiry } = renderForm()
    expect(screen.getByRole('button', { name: /SBU/ })).toHaveTextContent('Ocean Exports')
    await user.type(screen.getByRole('combobox', { name: 'Customer' }), 'Acme Exports')
    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'DEHAM')
    await user.click(screen.getByRole('button', { name: 'Save Inquiry' }))
    await waitFor(() => expect(onCreateInquiry).toHaveBeenCalledTimes(1))
    expect(onCreateInquiry.mock.calls[0][0]).toMatchObject({
      customer_name: 'Acme Exports', origin: 'LKCMB', destination: 'DEHAM', sbu: 'Ocean Exports',
    })
    // The liner list comes from the app, not a fetch of its own
    expect(api.apiGetLiners).not.toHaveBeenCalled()
  })
})
