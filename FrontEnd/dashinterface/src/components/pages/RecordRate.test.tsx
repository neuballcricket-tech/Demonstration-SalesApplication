import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LinerRecord } from '../../types'
import RecordRate from './RecordRate'

const api = vi.hoisted(() => ({
  apiGetTradeLanes: vi.fn(), apiGetEmployeesDb: vi.fn(), apiGetClientsDb: vi.fn(),
  apiCreateTariffRate: vi.fn(), apiCreateContractedRate: vi.fn(), apiValidatePort: vi.fn(),
  apiUploadBulkTariffRates: vi.fn(), apiCreateRateUpload: vi.fn(), apiGetRateUpload: vi.fn(), apiListOpenRateUploads: vi.fn(),
  apiGetRateUploadReview: vi.fn(), apiConfirmUploadFlags: vi.fn(), apiApproveRateUpload: vi.fn(), apiSetUploadRowsDecision: vi.fn(),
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
  api.apiListOpenRateUploads.mockResolvedValue([])
  api.apiValidatePort.mockImplementation(async (q: string) => ({
    status: 'valid', port: { port_code: q.toUpperCase(), port_name: q.toUpperCase(), country: '', country_code: '' },
  }))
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
    expect(api.apiCreateTariffRate.mock.calls[0][0]).toHaveProperty('emp_id_sales')
    expect(api.apiCreateTariffRate.mock.calls[0][0]).not.toHaveProperty('salesperson')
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
  const pickCarrierFormat = async (user: User) => {
    await user.click(screen.getByRole('button', { name: /Sheet format$/ }))
    await user.click(screen.getByRole('option', { name: 'Carrier file (AI reads it)' }))
  }
  const STATUS = { upload_id: 7, lin_id: 1, filename: 'one.xlsx', progress: {}, error: null, stale: false, created_at: '', approved_at: null }
  const flag = (code: string, severity: 'block' | 'confirm' | 'info', confirmed_by: number | null = null) =>
    ({ code, severity, message: code, refs: [], confirmed_by, confirmed_at: null })
  const ROW = {
    row_id: 1, sheet_id: 3, table_ref: 'T1', extracted: { rate: { ref: 'N11', cell_value: 5308, verified: true } },
    origin_text: 'LKCMB', origin: 'LKCMB', destination_text: 'Valencia', destination: 'ESVLC', dest_place: null, routing: null,
    container_raw: 'OFT 20', container_type: '20GP', cargo_type: 'dry', rate: 5308, rate_raw: '5308', currency: 'USD',
    valid_from: '2026-09-01', valid_to: '2026-09-15', free_time: null, transit: null, tr_ln_id: 9, vessel: null, note: null, special_remark: null,
    change_kind: 'changed', prev_rate: 4168, delta: 1140, change_group: 'MED|20GP|USD|+1,140', flags: [flag('price_change', 'confirm')],
    decision: 'include', edits: [], blocked: true,
  }
  const REVIEW = {
    upload: { ...STATUS, status: 'review' }, summary: { rows: 1, ai_seconds: 95 }, flags: [],
    sheets: [{ sheet_id: 3, sheet_index: 0, sheet_name: 'MED', status: 'read', tr_ln_id: 9, suggested_tr_ln_id: 9, signals: {}, flags: [], row_count: 1 }],
    groups: [{ change_group: 'MED|20GP|USD|+1,140', sheet_name: 'MED', kind: 'change', container_type: '20GP', delta: 1140, rows: 1, open: 1 }],
    rows: [ROW], can_approve: false, blockers: 1, approval_preview: { insert: 1, update: 0, unchanged: 0, trim: 0, excluded: 0 },
  }

  it('offers the standard template and saves a standardized sheet on upload, listing the failed rows', async () => {
    api.apiUploadBulkTariffRates.mockResolvedValue({
      inserted_count: 3, tar_ids: [1, 2, 3], failed_count: 1,
      failed_rows: [{ row: 5, errors: [{ loc: ['body', 'rate'], msg: 'Field required' }] }],
    })
    const { user, container } = await renderRecordRate()
    await openBulk(user)
    expect(screen.getByRole('link', { name: 'Download standard template' })).toHaveAttribute('href', '/tariff_rates_template.xlsx')
    expect(screen.getByRole('button', { name: /Sheet format$/ })).toHaveTextContent('Standardized template')

    const file = new File(['x'], 'rates.xlsx')
    await user.upload(fileInput(container), file)
    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('3 saved, 1 failed')
    expect(status).toHaveTextContent('Row 5 - body.rate: Field required')
    expect(api.apiUploadBulkTariffRates).toHaveBeenCalledWith(file)
    expect(api.apiCreateRateUpload).not.toHaveBeenCalled()
  })

  it('asks for the carrier before reading a carrier file', async () => {
    const { user, container, onFlash } = await renderRecordRate()
    await openBulk(user)
    await pickCarrierFormat(user)
    await user.upload(fileInput(container), new File(['x'], 'one.xlsx'))
    expect(onFlash).toHaveBeenCalledWith('Choose the carrier this file is from')
    expect(api.apiCreateRateUpload).not.toHaveBeenCalled()
  })

  it('reads a carrier file in the background, then shows the review and saves it in one step', async () => {
    api.apiCreateRateUpload.mockResolvedValue({ ...STATUS, status: 'queued' })
    api.apiGetRateUpload.mockResolvedValue({ ...STATUS, status: 'review' })
    api.apiGetRateUploadReview.mockResolvedValue(REVIEW)
    api.apiConfirmUploadFlags.mockResolvedValue({ message: '1 flag(s) confirmed' })
    api.apiApproveRateUpload.mockResolvedValue({ upload_id: 7, inserted: 0, updated: 1, unchanged: 0, trimmed: 1, excluded: 0, tar_ids: [5] })
    const { user, container } = await renderRecordRate()
    await openBulk(user)
    await pickCarrierFormat(user)
    await user.click(screen.getByRole('button', { name: /Carrier$/ }))
    await user.click(screen.getByRole('option', { name: 'MSC' }))
    await user.upload(fileInput(container), new File(['x'], 'one.xlsx'))
    expect(api.apiCreateRateUpload).toHaveBeenCalledWith(expect.any(File), 1)
    expect(await screen.findByText(/Reading/)).toBeInTheDocument()

    expect(await screen.findByText('MSC · Tariff rates', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByText('1 price change since the last upload')).toBeInTheDocument()
    expect(within(screen.getByRole('button', { name: 'LKCMB to Valencia, 20GP: 5,308' })).getByText('▲ 1,140')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save 1 rate to Rate List' }))
    await user.click(screen.getByRole('checkbox', { name: "I've checked these against the carrier's rates" }))
    await user.click(screen.getByRole('button', { name: 'Save 1 rate' }))
    await waitFor(() => expect(api.apiApproveRateUpload).toHaveBeenCalledWith(7))
    expect(api.apiConfirmUploadFlags).toHaveBeenCalledWith(7, { row_ids: [1] })
  })

  it('opens an upload straight on its review when linked from the chat', async () => {
    api.apiGetRateUpload.mockResolvedValue({ ...STATUS, status: 'review' })
    api.apiGetRateUploadReview.mockResolvedValue(REVIEW)
    render(<RecordRate onFlash={vi.fn()} onGoBack={vi.fn()} linerList={LINERS} openUploadId={7} />)
    expect(await screen.findByText('MSC · Tariff rates')).toBeInTheDocument()
    expect(api.apiGetRateUpload).toHaveBeenCalledWith(7)
  })

  it('refuses a file that is not .xlsx, and flashes a failed upload', async () => {
    api.apiUploadBulkTariffRates.mockRejectedValue(new Error('Bad sheet'))
    const { user, container, onFlash } = await renderRecordRate()
    await openBulk(user)
    await user.upload(fileInput(container), new File(['x'], 'rates.xls'))
    expect(onFlash).toHaveBeenCalledWith('Choose an Excel .xlsx file')
    expect(api.apiUploadBulkTariffRates).not.toHaveBeenCalled()

    await user.upload(fileInput(container), new File(['x'], 'rates.xlsx'))
    await waitFor(() => expect(onFlash).toHaveBeenCalledWith('Tariff upload failed: Bad sheet'))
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
