import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import RecordRate from './RecordRate'

const api = vi.hoisted(() => ({
  apiGetPorts: vi.fn(), apiGetLiners: vi.fn(), apiGetTradeLanes: vi.fn(), apiGetEmployeesDb: vi.fn(), apiGetClientsDb: vi.fn(),
  apiCreateTariffRate: vi.fn(),
}))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

async function renderRecordRate() {
  const onFlash = vi.fn()
  render(<RecordRate onFlash={onFlash} onGoBack={vi.fn()} />)
  await act(async () => {}) // the reference lists are in
  return { onFlash, user: userEvent.setup({ delay: null }) }
}

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.apiGetPorts.mockResolvedValue([])
  api.apiGetLiners.mockResolvedValue([])
  api.apiGetTradeLanes.mockResolvedValue([])
  api.apiGetEmployeesDb.mockResolvedValue([])
  api.apiGetClientsDb.mockResolvedValue([])
  api.apiCreateTariffRate.mockResolvedValue({})
})

describe('RecordRate trade lanes', () => {
  it('does not offer lanes without an id, and the save still asks for a trade lane', async () => {
    api.apiGetTradeLanes.mockResolvedValue([{ tr_ln_id: 1, tr_ln_name: 'Asia - Europe' }, { tr_ln_id: 2, tr_ln_name: 'Asia - America' }])
    api.apiGetLiners.mockResolvedValue([{ lin_id: 1, name: 'MSC', is_on_inttra: false, has_portal: false }])
    const { user, onFlash } = await renderRecordRate()
    await user.click(screen.getByRole('button', { name: /Trade Lane$/ }))
    expect(screen.queryByRole('option')).not.toBeInTheDocument()

    await user.type(screen.getByRole('spinbutton', { name: 'Rate, row 1' }), '100')
    await user.click(screen.getByRole('button', { name: 'Review & Save' }))
    await user.click(screen.getByRole('button', { name: /Confirm & Save/ }))
    expect(onFlash).toHaveBeenCalledWith('Select a trade lane before saving.')
    expect(api.apiCreateTariffRate).not.toHaveBeenCalled()
  })

  it('offers the lanes that have an id and saves the picked one', async () => {
    api.apiGetTradeLanes.mockResolvedValue([{ trln_id: null, trln_name: 'No id' }, { trln_id: 7, trln_name: 'Asia - Europe' }])
    const { user } = await renderRecordRate()
    const lane = screen.getByRole('button', { name: /Trade Lane$/ })
    await user.click(lane)
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Asia - Europe'])
    await user.click(screen.getByRole('option', { name: 'Asia - Europe' }))

    await user.type(screen.getByRole('spinbutton', { name: 'Rate, row 1' }), '100')
    await user.click(screen.getByRole('button', { name: 'Review & Save' }))
    await user.click(screen.getByRole('button', { name: /Confirm & Save/ }))
    expect(api.apiCreateTariffRate).toHaveBeenCalledTimes(1)
    expect(api.apiCreateTariffRate.mock.calls[0][0]).toMatchObject({ tr_ln_id: 7, rate: 100 })
  })
})

describe('RecordRate required fields', () => {
  it.each(['Tariff Rate', 'Contracted', 'NAC'])('marks the starred container columns as required for %s', async (type) => {
    const { user } = await renderRecordRate()
    await user.click(screen.getByRole('button', { name: type }))
    expect(screen.getByRole('group', { name: 'Rate Type' })).toHaveAccessibleDescription('Required')
    expect(screen.getByRole('button', { name: /Container type, row 1$/ })).toHaveAccessibleDescription('Required')
    expect(screen.getByRole('spinbutton', { name: 'Rate, row 1' })).toBeRequired()
    expect(screen.getByRole('textbox', { name: 'Max weight, row 1' })).not.toBeRequired()
    expect(screen.getByRole('button', { name: /Currency, row 1$/ })).not.toHaveAccessibleDescription()
  })
})

describe('RecordRate Applicable Customers', () => {
  it('names the customer field by its label, and clicking the label focuses it', async () => {
    api.apiGetClientsDb.mockResolvedValue([{ cli_id: 1, name: 'Acme Exports Ltd' }])
    const { user } = await renderRecordRate()
    await user.click(screen.getByRole('button', { name: 'Contracted' }))
    const input = screen.getByRole('combobox', { name: 'Applicable Customers' })
    expect(input).toHaveAttribute('placeholder', 'Type to add customers...')
    await user.click(screen.getByText('Applicable Customers'))
    expect(input).toHaveFocus()
  })
})
