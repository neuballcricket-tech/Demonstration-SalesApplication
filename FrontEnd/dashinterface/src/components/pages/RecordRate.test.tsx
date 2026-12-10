import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LinerRecord } from '../../types'
import RecordRate from './RecordRate'

const api = vi.hoisted(() => ({
  apiGetTradeLanes: vi.fn(), apiGetEmployeesDb: vi.fn(), apiGetClientsDb: vi.fn(),
  apiCreateTariffRate: vi.fn(), apiCreateContractedRate: vi.fn(), apiValidatePort: vi.fn(),
  apiUploadBulkTariffRates: vi.fn(), apiIngestTariffRates: vi.fn(), apiValidateTariffRates: vi.fn(),
}))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

type User = ReturnType<typeof userEvent.setup>

const LINERS = [{ lin_id: 1, name: 'MSC', scac: 'MSCU', is_on_intra: false, has_portal: false }] as LinerRecord[]

async function renderRecordRate() {
  const onFlash = vi.fn()
  const { container } = render(<RecordRate onFlash={onFlash} onGoBack={vi.fn()} linerList={LINERS} />)
  await act(async () => {}) // the reference lists are in
  return { onFlash, container, user: userEvent.setup({ delay: null, applyAccept: false }) }
}

// Enter checks the port with the backend (mocked), which commits it
const typePort = async (user: User, name: 'Origin' | 'Destination', code: string) => {
  const input = screen.getByRole('combobox', { name })
  await user.type(input, `${code}{Enter}`)
  await waitFor(() => expect(input).toHaveValue(code))
  await user.keyboard('{Escape}')
}

const pickLane = async (user: User, lane: string) => {
  await user.click(screen.getByRole('button', { name: /Trade Lane$/ }))
  await user.click(screen.getByRole('option', { name: lane }))
}

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.apiGetTradeLanes.mockResolvedValue([])
  api.apiGetEmployeesDb.mockResolvedValue([])
  api.apiGetClientsDb.mockResolvedValue([])
  api.apiCreateTariffRate.mockResolvedValue({})
  api.apiCreateContractedRate.mockResolvedValue({})
  api.apiValidatePort.mockImplementation(async (q: string) => ({
    status: 'valid', port: { port_code: q.toUpperCase(), port_name: q.toUpperCase(), country: '', country_code: '' },
  }))
  api.apiValidateTariffRates.mockResolvedValue({
    total_rows: 0, valid_count: 0, invalid_count: 0, rows: [],
  })
  api.apiUploadBulkTariffRates.mockResolvedValue({
    inserted_count: 0, tar_ids: [], failed_count: 0, failed_rows: [],
  })
  api.apiIngestTariffRates.mockResolvedValue({
    inserted_count: 0, tar_ids: [], failed_count: 0, failed_rows: [],
  })
})

describe('RecordRate trade lanes', () => {
  it('does not offer lanes without an id, and cannot be reviewed without a trade lane', async () => {
    api.apiGetTradeLanes.mockResolvedValue([{ trln_id: null, trln_name: 'No id' }])
    const { user } = await renderRecordRate()
    const lane = screen.getByRole('button', { name: /Trade Lane$/ })
    expect(lane).toHaveTextContent('No trade lanes available')
    await user.click(lane)
    expect(screen.queryByRole('option')).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'DEHAM')
    await user.type(screen.getByRole('spinbutton', { name: 'Rate, row 1' }), '100')
    expect(screen.getByRole('button', { name: 'Review & Save' })).toBeDisabled()
    expect(api.apiCreateTariffRate).not.toHaveBeenCalled()
  })

  it('says when the trade lanes are loading or could not be loaded', async () => {
    api.apiGetTradeLanes.mockReturnValue(new Promise(() => {}))
    const { unmount } = render(<RecordRate onFlash={vi.fn()} onGoBack={vi.fn()} linerList={LINERS} />)
    expect(screen.getByRole('button', { name: /Trade Lane$/ })).toHaveTextContent('Loading trade lanes…')
    unmount()

    api.apiGetTradeLanes.mockRejectedValue(new Error('down'))
    await renderRecordRate()
    expect(screen.getByRole('button', { name: /Trade Lane$/ })).toHaveTextContent('Could not load trade lanes')
  })

  it('needs the trade lane, both ports and a rate, then saves the picked lane', async () => {
    api.apiGetTradeLanes.mockResolvedValue([{ trln_id: null, trln_name: 'No id' }, { trln_id: 7, trln_name: 'Asia - Europe' }])
    const { user } = await renderRecordRate()
    await user.click(screen.getByRole('button', { name: /Trade Lane$/ }))
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Asia - Europe'])
    await user.click(screen.getByRole('option', { name: 'Asia - Europe' }))

    const review = screen.getByRole('button', { name: 'Review & Save' })
    await user.type(screen.getByRole('spinbutton', { name: 'Rate, row 1' }), '100')
    expect(review).toBeDisabled()
    await typePort(user, 'Origin', 'LKCMB')
    expect(review).toBeDisabled()
    await typePort(user, 'Destination', 'DEHAM')
    expect(review).toBeEnabled()

    await user.click(review)
    // The trade lane is listed under Route in the review
    expect(screen.getByText('Trade Lane').nextSibling).toHaveTextContent('Asia - Europe')
    await user.click(screen.getByRole('button', { name: /Confirm & Save/ }))
    expect(api.apiCreateTariffRate).toHaveBeenCalledTimes(1)
    expect(api.apiCreateTariffRate.mock.calls[0][0]).toMatchObject({ tr_ln_id: 7, rate: 100, origin: 'LKCMB', destination: 'DEHAM' })
  })

  it('asks for a trade lane on Contracted and NAC rates too, and saves it', async () => {
    api.apiGetTradeLanes.mockResolvedValue([{ trln_id: 3, trln_name: 'Asia - America' }])
    const { user } = await renderRecordRate()
    await user.click(screen.getByRole('button', { name: 'NAC' }))
    expect(screen.getByRole('button', { name: /Trade Lane$/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Contracted' }))
    await pickLane(user, 'Asia - America')
    await typePort(user, 'Origin', 'LKCMB')
    await typePort(user, 'Destination', 'USNYC')
    await user.type(screen.getByRole('spinbutton', { name: 'Rate, row 1' }), '900')
    // The backend requires contract_ref_id, so a Contracted rate cannot be reviewed without its Contract Reference
    expect(screen.getByRole('button', { name: 'Review & Save' })).toBeDisabled()
    await user.type(screen.getByRole('textbox', { name: 'Contract Reference' }), '   ')
    expect(screen.getByRole('button', { name: 'Review & Save' })).toBeDisabled()
    await user.clear(screen.getByRole('textbox', { name: 'Contract Reference' }))
    await user.type(screen.getByRole('textbox', { name: 'Contract Reference' }), 'CR-1')
    await user.click(screen.getByRole('button', { name: 'Review & Save' }))
    await user.click(screen.getByRole('button', { name: /Confirm & Save/ }))
    expect(api.apiCreateContractedRate.mock.calls[0][0]).toMatchObject({ tr_ln_id: 3, rate: 900, contract_ref_id: 'CR-1' })
  })
})

describe('RecordRate Excel upload', () => {
  const fileInput = (container: HTMLElement) => container.querySelector('input[type="file"]') as HTMLInputElement
  const openBulk = async (user: User) => {
    await user.click(screen.getByRole('button', { name: 'Excel Upload' }))
  }
  const ROW = {
    liner: 'ONE', trade_lane: 'Asia - Europe', origin: 'LKCMB', destination: 'DEHAM', container_type: '40HC',
    rate: 1200, currency: 'USD', valid_from: '2026-12-01', valid_to: '2026-12-31', max_weight: 0, free_time: null, note: null,
  }

  it('uploads a file, validates, and shows the preview table', async () => {
    api.apiValidateTariffRates.mockResolvedValue({
      total_rows: 2, valid_count: 2, invalid_count: 0,
      rows: [
        { row_number: 1, valid: true, errors: [], data: ROW },
        { row_number: 2, valid: true, errors: [], data: { ...ROW, container_type: '20GP', rate: 800 } },
      ],
    })
    const { user, container } = await renderRecordRate()
    await openBulk(user)
    expect(screen.getByRole('link', { name: 'Download standard template' })).toHaveAttribute('href', '/tariff_rates_template.xlsx')
    expect(screen.getByRole('button', { name: /Sheet format$/ })).toHaveTextContent('Standardized')

    const file = new File(['x'], 'rates.xlsx')
    await user.upload(fileInput(container), file)
    expect(await screen.findByText('All 2 rate(s) passed validation')).toBeInTheDocument()
    expect(api.apiValidateTariffRates).toHaveBeenCalledWith(file)

    const table = screen.getByRole('table')
    expect(within(table).getByRole('columnheader', { name: 'Trade Lane' })).toBeInTheDocument()
    expect(within(table).getAllByRole('cell', { name: 'Asia - Europe' })).toHaveLength(2)
  })

  it('shows the preview table with remove buttons', async () => {
    api.apiValidateTariffRates.mockResolvedValue({
      total_rows: 2, valid_count: 2, invalid_count: 0,
      rows: [
        { row_number: 1, valid: true, errors: [], data: ROW },
        { row_number: 2, valid: true, errors: [], data: { ...ROW, container_type: '20GP', rate: 800 } },
      ],
    })
    const { user, container } = await renderRecordRate()
    await openBulk(user)
    expect(screen.getByText('Rows are validated before saving. Review and confirm.')).toBeInTheDocument()

    await user.upload(fileInput(container), new File(['x'], 'rates.xlsx'))
    expect(await screen.findByText('All 2 rate(s) passed validation')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove row 2' }))
    expect(screen.queryByRole('button', { name: 'Remove row 2' })).not.toBeInTheDocument()
    expect(screen.getByText('Preview (1 rates)')).toBeInTheDocument()
  })

  it('keeps the Excel mode open while validation runs, so its result is not lost', async () => {
    let finish!: (r: unknown) => void
    api.apiValidateTariffRates.mockReturnValue(new Promise(r => { finish = r }))
    const { user, container } = await renderRecordRate()
    await openBulk(user)
    await user.upload(fileInput(container), new File(['x'], 'rates.xlsx'))
    for (const name of ['Manual Entry', 'Excel Upload', 'Tariff Rate', 'Contracted', 'NAC']) {
      expect(screen.getByRole('button', { name })).toBeDisabled()
    }
    finish({
      total_rows: 1, valid_count: 1, invalid_count: 0,
      rows: [{ row_number: 1, valid: true, errors: [], data: ROW }],
    })
    expect(await screen.findByText('All 1 rate(s) passed validation')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Manual Entry' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'NAC' })).toBeEnabled()
  })

  it('shows per-row validation errors with status icons', async () => {
    const ROW_INVALID = { ...ROW, liner: 'ACME', destination: 'ZZZZZ' }
    api.apiValidateTariffRates.mockResolvedValue({
      total_rows: 2, valid_count: 1, invalid_count: 1,
      rows: [
        { row_number: 1, valid: true, errors: [], data: ROW },
        { row_number: 2, valid: false, errors: ["Liner 'ACME' not found", "Destination 'ZZZZZ' not found in port table"], data: ROW_INVALID },
      ],
    })

    const { user, container } = await renderRecordRate()
    await openBulk(user)
    await user.upload(fileInput(container), new File(['x'], 'rates.xlsx'))

    expect(await screen.findByText('1 valid, 1 invalid out of 2 rate(s)')).toBeInTheDocument()
    expect(screen.getByLabelText('Valid')).toBeInTheDocument()
    expect(screen.getByLabelText('Invalid')).toBeInTheDocument()
  })

  it('flashes an error when validation fails', async () => {
    api.apiValidateTariffRates.mockRejectedValue(new Error('Validation service unavailable'))

    const { user, container, onFlash } = await renderRecordRate()
    await openBulk(user)
    await user.upload(fileInput(container), new File(['x'], 'rates.xlsx'))

    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Validation failed: Validation service unavailable'))
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('refuses a file that is not .xlsx, and flashes a failed validation', async () => {
    api.apiValidateTariffRates.mockRejectedValue(new Error('Bad sheet'))
    const { user, container, onFlash } = await renderRecordRate()
    await openBulk(user)
    await user.upload(fileInput(container), new File(['x'], 'rates.xls'))
    expect(onFlash).toHaveBeenCalledWith('Choose an Excel .xlsx file')
    expect(api.apiValidateTariffRates).not.toHaveBeenCalled()

    await user.upload(fileInput(container), new File(['x'], 'rates.xlsx'))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Validation failed: Bad sheet'))
  })

  it('shows the Upload button only when all rows are valid', async () => {
    const ROW_INVALID = { ...ROW, liner: 'ACME', destination: 'ZZZZZ' }
    api.apiValidateTariffRates.mockResolvedValue({
      total_rows: 2, valid_count: 1, invalid_count: 1,
      rows: [
        { row_number: 1, valid: true, errors: [], data: ROW },
        { row_number: 2, valid: false, errors: ["Liner 'ACME' not found"], data: ROW_INVALID },
      ],
    })
    const { user, container } = await renderRecordRate()
    await openBulk(user)
    await user.upload(fileInput(container), new File(['x'], 'rates.xlsx'))
    expect(await screen.findByText('1 valid, 1 invalid out of 2 rate(s)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Upload \d+ Rate/ })).not.toBeInTheDocument()
  })

  it('opens confirmation modal and uploads on confirm', async () => {
    api.apiValidateTariffRates.mockResolvedValue({
      total_rows: 2, valid_count: 2, invalid_count: 0,
      rows: [
        { row_number: 1, valid: true, errors: [], data: ROW },
        { row_number: 2, valid: true, errors: [], data: { ...ROW, container_type: '20GP', rate: 800 } },
      ],
    })
    api.apiIngestTariffRates.mockResolvedValue({ inserted_count: 2, tar_ids: [1, 2], failed_count: 0, failed_rows: [] })

    const { user, container, onFlash } = await renderRecordRate()
    await openBulk(user)
    const file = new File(['x'], 'rates.xlsx')
    await user.upload(fileInput(container), file)
    expect(await screen.findByText('All 2 rate(s) passed validation')).toBeInTheDocument()

    // Upload button visible and opens modal
    await user.click(screen.getByRole('button', { name: 'Upload 2 Rate(s)' }))
    expect(screen.getByRole('dialog', { name: 'Confirm Upload' })).toBeInTheDocument()
    expect(screen.getByText('All 2 rate(s) passed validation and will be uploaded.')).toBeInTheDocument()

    // Confirm triggers upload — now sends JSON rows (not the file) via apiIngestTariffRates
    await user.click(screen.getByRole('button', { name: 'Upload' }))
    await waitFor(() => expect(api.apiIngestTariffRates).toHaveBeenCalledTimes(1))
    const sentRows = api.apiIngestTariffRates.mock.calls[0][0]
    expect(sentRows).toHaveLength(2)
    expect(sentRows[0]).toMatchObject({ ...ROW, updated_by: 6, emp_id_sales: 6 })
    expect(sentRows[1]).toMatchObject({ ...ROW, container_type: '20GP', rate: 800, updated_by: 6, emp_id_sales: 6 })
    expect(onFlash).toHaveBeenCalledWith('2 rate(s) uploaded successfully')
    // Modal and table cleared after success
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('flashes an error when upload fails after confirmation', async () => {
    api.apiValidateTariffRates.mockResolvedValue({
      total_rows: 1, valid_count: 1, invalid_count: 0,
      rows: [{ row_number: 1, valid: true, errors: [], data: ROW }],
    })
    api.apiIngestTariffRates.mockRejectedValue(new Error('Server error'))

    const { user, container, onFlash } = await renderRecordRate()
    await openBulk(user)
    await user.upload(fileInput(container), new File(['x'], 'rates.xlsx'))
    expect(await screen.findByText('All 1 rate(s) passed validation')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Upload 1 Rate(s)' }))
    await user.click(screen.getByRole('button', { name: 'Upload' }))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Upload failed: Server error'))
    // Modal closed but preview table remains
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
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
