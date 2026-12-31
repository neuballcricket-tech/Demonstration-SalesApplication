import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from 'react-aria-components'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StaffRateAccess } from '../../api'
import RateAccess from './RateAccess'

const api = vi.hoisted(() => ({ apiListRateAccess: vi.fn(), apiSetRateAccess: vi.fn() }))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

// Synthetic people
const STAFF: StaffRateAccess[] = [
  { emp_id: 21, name: 'Amal Test', primary_role: 'SE', rate_types: ['tariff_rates', 'fak_rates', 'nac'], valid_to: null, reason: 'Handles the FAK desk' },
  { emp_id: 22, name: 'Dilini Test', primary_role: 'SE', rate_types: [], valid_to: null, reason: null },
  { emp_id: 23, name: 'Kasun Test', primary_role: 'CS', rate_types: ['contracted_rates'], valid_to: '2099-01-31T18:29:59Z', reason: 'Cover' },
]

function open() {
  const onFlash = vi.fn()
  render(<I18nProvider locale="en-GB"><RateAccess onFlash={onFlash} /></I18nProvider>)
  return { onFlash, user: userEvent.setup({ delay: null }) }
}

const rowOf = (name: string) => screen.getByRole('row', { name: new RegExp(name) })

beforeEach(() => {
  vi.clearAllMocks()
  api.apiListRateAccess.mockResolvedValue(STAFF)
})

describe('RateAccess', () => {
  it('lists each person with their role, rate types, end and reason', async () => {
    open()
    await screen.findByText('Amal Test')
    expect(screen.getByText('3 people')).toBeInTheDocument()
    const amal = rowOf('Amal Test')
    expect(within(amal).getByText('Sales Executive')).toBeInTheDocument()
    for (const pill of ['Tariff', 'FAK', 'NAC']) expect(within(amal).getByText(pill)).toBeInTheDocument()
    expect(within(amal).getByText('Handles the FAK desk')).toBeInTheDocument()
    expect(within(rowOf('Dilini Test')).getByText('None yet')).toBeInTheDocument()
    expect(within(rowOf('Kasun Test')).getByText('31/01/2099')).toBeInTheDocument()
    expect(within(rowOf('Kasun Test')).getByText('Customer Service Executive')).toBeInTheDocument()
  })

  it('narrows the list by search and by whether people have rate types', async () => {
    const { user } = open()
    await screen.findByText('Amal Test')
    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'kasun')
    expect(screen.queryByText('Amal Test')).not.toBeInTheDocument()
    expect(screen.getByText('Kasun Test')).toBeInTheDocument()
    await user.clear(screen.getByRole('searchbox', { name: 'Search' }))
    await user.click(screen.getByRole('button', { name: /Show/ }))
    await user.click(screen.getByRole('option', { name: 'None yet' }))
    expect(screen.getByText('Dilini Test')).toBeInTheDocument()
    expect(screen.queryByText('Amal Test')).not.toBeInTheDocument()
  })

  it('saves the ticked types with the reason and end date, then shows the new types', async () => {
    api.apiSetRateAccess.mockResolvedValue({ ...STAFF[1], rate_types: ['fak_rates', 'nac'], reason: 'Handles the FAK desk' })
    const { user, onFlash } = open()
    await screen.findByText('Dilini Test')
    await user.click(within(rowOf('Dilini Test')).getByRole('button', { name: 'Edit rate types for Dilini Test' }))
    const dialog = await screen.findByRole('dialog', { name: 'Rate types for Dilini Test' })
    expect(within(dialog).getByText('Only their customers\' contracts')).toBeInTheDocument()
    expect(within(dialog).getByText('Only for customers they look after')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('checkbox', { name: /FAK/ }))
    await user.click(within(dialog).getByRole('checkbox', { name: /NAC/ }))
    await user.type(within(dialog).getByRole('textbox', { name: /Reason/ }), '  Handles the FAK desk ')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(api.apiSetRateAccess).toHaveBeenCalledWith(22, { rate_types: ['fak_rates', 'nac'], reason: 'Handles the FAK desk' })
    expect(onFlash).toHaveBeenCalledWith('Rate types saved for Dilini Test')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(rowOf('Dilini Test')).getByText('FAK')).toBeInTheDocument()
  })

  it('starts the window with what the person has, and Select all and Clear tick every box or none', async () => {
    const { user } = open()
    await screen.findByText('Amal Test')
    await user.click(screen.getByRole('button', { name: 'Edit rate types for Amal Test' }))
    const dialog = await screen.findByRole('dialog')
    const ticked = () => within(dialog).getAllByRole('checkbox').filter(c => (c as HTMLInputElement).checked).length
    expect(ticked()).toBe(3)
    await user.click(within(dialog).getByRole('button', { name: 'Select all' }))
    expect(ticked()).toBe(7)
    await user.click(within(dialog).getByRole('button', { name: 'Clear' }))
    expect(ticked()).toBe(0)
  })

  it('asks for a reason before saving and shows a refusal from the server', async () => {
    api.apiSetRateAccess.mockRejectedValue(Object.assign(new Error("You can't set this person's rate types"), { status: 403 }))
    const { user } = open()
    await screen.findByText('Amal Test')
    await user.click(screen.getByRole('button', { name: 'Edit rate types for Amal Test' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(within(dialog).getByText('Say why you are making this change.')).toBeInTheDocument()
    expect(api.apiSetRateAccess).not.toHaveBeenCalled()
    await user.type(within(dialog).getByRole('textbox', { name: /Reason/ }), 'Moved desk')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent("You can't set this person's rate types")
  })

  it("keeps the person's end date when it is not changed", async () => {
    api.apiSetRateAccess.mockResolvedValue(STAFF[2])
    const { user } = open()
    await screen.findByText('Kasun Test')
    await user.click(screen.getByRole('button', { name: 'Edit rate types for Kasun Test' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByRole('textbox', { name: /Reason/ }), 'Add FAK')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    const local = new Date('2099-01-31T18:29:59Z')
    const day = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}`
    expect(api.apiSetRateAccess).toHaveBeenCalledWith(23, {
      rate_types: ['contracted_rates'], reason: 'Add FAK', valid_to: new Date(`${day}T23:59:59`).toISOString(),
    })
  })

  it('offers a retry when the list cannot load', async () => {
    api.apiListRateAccess.mockRejectedValueOnce(new Error('Server error (500)'))
    const { user } = open()
    expect(await screen.findByText('Server error (500)')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Retry/ }))
    expect(await screen.findByText('Amal Test')).toBeInTheDocument()
  })
})
