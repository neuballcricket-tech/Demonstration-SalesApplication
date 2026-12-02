import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PortValidationResult, ValidatedPort } from '../../api'
import PortCombobox from './PortCombobox'
import { Field } from '../ui'

const api = vi.hoisted(() => ({ apiValidatePort: vi.fn(), apiCreatePort: vi.fn() }))
vi.mock('../../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api')>()), ...api }))

// Stand-in for the backend port table
const PORTS: ValidatedPort[] = [
  { port_code: 'LKCMB', port_name: 'Colombo', country: 'Sri Lanka', country_code: 'LK' },
  { port_code: 'DEHAM', port_name: 'Hamburg', country: 'Germany', country_code: 'DE' },
  { port_code: 'SGSIN', port_name: 'Singapore', country: 'Singapore', country_code: 'SG' },
  { port_code: 'LKGAL', port_name: 'Galle', country: 'Sri Lanka', country_code: 'LK' },
]
const norm = (s: string) => s.toLowerCase().replace(/[/,]+/g, ' ').replace(/\s+/g, ' ').trim()
function validate(q: string): PortValidationResult {
  const n = norm(q)
  const port = PORTS.find(p => p.port_code.toLowerCase() === n || norm(`${p.port_name} ${p.country}`) === n)
  return port ? { status: 'valid', port } : { status: 'not_found' }
}

beforeEach(() => {
  api.apiValidatePort.mockReset().mockImplementation(async (q: string) => validate(q))
  api.apiCreatePort.mockReset().mockImplementation(async (port: unknown) => port)
})

function Harness({ initial = '', onChange = () => {} }: { initial?: string; onChange?: (code: string) => void }) {
  const [v, setV] = useState(initial)
  return (
    <>
      <PortCombobox
        value={v}
        onChange={(code) => {
          onChange(code)
          setV(code)
        }}
        placeholder="Origin port"
      />
      <button type="button" onClick={() => setV('')}>
        reset
      </button>
    </>
  )
}

describe('PortCombobox', () => {
  it('is a combobox named by its placeholder, with a default placeholder', () => {
    render(<Harness />)
    expect(screen.getByRole('combobox', { name: 'Origin port' })).toHaveAttribute('placeholder', 'Origin port')
    render(<PortCombobox value="" onChange={() => {}} />)
    expect(screen.getByPlaceholderText('Type port name or UNLOCODE')).toBeInTheDocument()
  })

  it('shows the curated list on focus', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('combobox'))
    expect((await screen.findAllByRole('option')).length).toBeGreaterThan(30)
  })

  it('lists curated ports as code with label', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.type(screen.getByRole('combobox'), 'hamb')
    const option = screen.getByRole('option', { name: 'DEHAM' })
    expect(option).toHaveAccessibleDescription('Hamburg, Germany')
  })

  it('filters with slash format like "Port/Country"', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.type(screen.getByRole('combobox'), 'colombo/sri')
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['LKCMBColombo, Sri Lanka'])
  })

  it('typing does not call onChange until a port is committed', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)
    await user.type(screen.getByRole('combobox'), 'ham')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('a typed code is checked with the backend on Enter, then committed', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)
    await user.type(screen.getByRole('combobox'), 'deham')
    expect(onChange).not.toHaveBeenCalled()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('DEHAM'))
    expect(api.apiValidatePort).toHaveBeenCalledWith('deham')
    expect(screen.getByRole('combobox')).toHaveValue('DEHAM')
    expect(screen.getByText('✓ Hamburg, Germany')).toBeInTheDocument()
  })

  it('picking a port calls onChange with its code', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)
    await user.type(screen.getByRole('combobox'), 'hamb')
    await user.click(screen.getByRole('option', { name: 'DEHAM' }))
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('DEHAM'))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(api.apiValidatePort).toHaveBeenCalledTimes(1)
    expect(api.apiValidatePort).toHaveBeenCalledWith('DEHAM')
    expect(screen.getByRole('combobox')).toHaveValue('DEHAM')
    expect(screen.getByText('✓ Hamburg, Germany')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
  })

  it('keyboard pick then Tab keeps the code', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)
    await user.type(screen.getByRole('combobox'), 'singap')
    await user.keyboard('{ArrowDown}{Enter}')
    await user.tab()
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('SGSIN'))
    expect(screen.getByText('✓ Singapore, Singapore')).toBeInTheDocument()
    expect(api.apiValidatePort).toHaveBeenCalledTimes(1)
  })

  it('clearing the input calls onChange with an empty string', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness initial="LKCMB" onChange={onChange} />)
    await user.clear(screen.getByRole('combobox'))
    expect(onChange).toHaveBeenLastCalledWith('')
  })

  it('editing a committed port clears the parent value until it is checked again', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness initial="LKCMB" onChange={onChange} />)
    await user.type(screen.getByRole('combobox'), 'X')
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith('')
    expect(screen.getByRole('combobox')).toHaveValue('LKCMBX')
    expect(screen.queryByText(/✓/)).not.toBeInTheDocument()
  })

  it('blur resolves a "Port/Country" label to its code', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)
    await user.type(screen.getByRole('combobox'), 'Colombo/Sri Lanka')
    await user.tab()
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('LKCMB'))
    expect(await screen.findByText('✓ Colombo, Sri Lanka')).toBeInTheDocument()
  })

  it('blur accepts a UNLOCODE the backend knows', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)
    await user.type(screen.getByRole('combobox'), 'lkgal')
    await user.tab()
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('LKGAL'))
    expect(await screen.findByText('✓ Galle, Sri Lanka')).toBeInTheDocument()
  })

  it('shows "Checking port..." while the backend answers, and drops an answer to older text', async () => {
    let answer!: (r: PortValidationResult) => void
    api.apiValidatePort.mockImplementationOnce(() => new Promise(r => { answer = r }))
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)
    const input = screen.getByRole('combobox')
    await user.type(input, 'deham')
    await user.tab()
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Checking port...'))
    // Typing again before the answer arrives makes that answer stale
    await user.type(input, 'x')
    answer({ status: 'valid', port: PORTS[1] })
    await new Promise(r => setTimeout(r, 0))
    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveValue('dehamx')
  })

  it('an ambiguous answer lists the matching ports to choose from', async () => {
    api.apiValidatePort.mockResolvedValueOnce({ status: 'ambiguous', candidates: [PORTS[0], PORTS[3]] })
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)
    await user.type(screen.getByRole('combobox'), 'Sri Lanka')
    await user.tab()
    expect(await screen.findByText(/Choose a matching port:/)).toBeInTheDocument()
    expect(screen.getByRole('combobox')).toHaveAccessibleDescription(/Choose a matching port:/)
    const galle = screen.getByRole('button', { name: 'LKGAL - Galle, Sri Lanka' })
    galle.focus()
    await user.keyboard('{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('LKGAL')
    expect(screen.getByText('✓ Galle, Sri Lanka')).toBeInTheDocument()
    // Pressed from the keyboard: focus goes back to the input
    expect(screen.getByRole('combobox')).toHaveFocus()
  })

  it('a service error shows the message with a Retry that checks again', async () => {
    api.apiValidatePort.mockRejectedValueOnce(new Error('The port service is unavailable. Please retry.'))
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)
    await user.type(screen.getByRole('combobox'), 'deham')
    await user.tab()
    expect(await screen.findByRole('alert')).toHaveTextContent('The port service is unavailable. Please retry.')
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-invalid', 'true')
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('DEHAM'))
    expect(api.apiValidatePort).toHaveBeenCalledTimes(2)
  })

  it('an unknown port offers to create it, and the created port is committed', async () => {
    api.apiValidatePort.mockResolvedValueOnce({ status: 'not_found' })
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)
    await user.type(screen.getByRole('combobox'), 'Hambantota/Sri Lanka')
    await user.tab()
    expect(await screen.findByRole('alert')).toHaveTextContent('Port not recognised.')
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('combobox')).toHaveAccessibleDescription(/Port not recognised\./)
    // The dialog only opens when asked for
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Create port' }))
    const dialog = await screen.findByRole('dialog', { name: 'Create port' })
    const d = within(dialog)
    // Pre-filled from the typed "Name/Country"
    expect(d.getByRole('textbox', { name: 'Port name' })).toHaveValue('Hambantota')
    expect(d.getByRole('textbox', { name: 'Country' })).toHaveValue('Sri Lanka')
    const create = screen.getByRole('button', { name: 'Create port' })
    expect(create).toBeDisabled() // no UN/LOCODE yet
    await user.type(d.getByRole('textbox', { name: 'UN/LOCODE' }), 'lkhbaz')
    expect(d.getByRole('textbox', { name: 'UN/LOCODE' })).toHaveValue('lkhba') // 5 characters at most
    await user.click(create)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.apiCreatePort).toHaveBeenCalledWith({ unlocode: 'LKHBA', name: 'Hambantota', country: 'Sri Lanka' })
    expect(onChange).toHaveBeenLastCalledWith('LKHBA')
    expect(screen.getByRole('combobox')).toHaveValue('LKHBA')
    expect(screen.getByText('✓ Hambantota, Sri Lanka')).toBeInTheDocument()
  })

  it('a typed UN/LOCODE pre-fills the code; a failed create keeps the dialog open with the error', async () => {
    api.apiValidatePort.mockResolvedValueOnce({ status: 'not_found' })
    api.apiCreatePort.mockRejectedValueOnce(new Error('Port already exists'))
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)
    await user.type(screen.getByRole('combobox'), 'lkhba')
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('button', { name: 'Create port' }))
    const d = within(await screen.findByRole('dialog', { name: 'Create port' }))
    expect(d.getByRole('textbox', { name: 'UN/LOCODE' })).toHaveValue('LKHBA')
    // The rule behind the disabled Create button is stated on the field
    expect(d.getByRole('textbox', { name: 'UN/LOCODE' })).toHaveAccessibleDescription('5 characters, e.g. LKCMB')
    await user.type(d.getByRole('textbox', { name: 'Port name' }), 'Hambantota')
    await user.type(d.getByRole('textbox', { name: 'Country' }), 'Sri Lanka')
    await user.click(screen.getByRole('button', { name: 'Create port' }))
    expect(await d.findByRole('alert')).toHaveTextContent('Port already exists')
    expect(onChange).not.toHaveBeenCalled()
    await user.click(d.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByText(/Port not recognised\./)).toBeInTheDocument()
  })

  it('shows an external value as its code with the label message, and resets', async () => {
    const user = userEvent.setup()
    render(<Harness initial="LKCMB" />)
    expect(screen.getByRole('combobox')).toHaveValue('LKCMB')
    expect(screen.getByText('✓ Colombo, Sri Lanka')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'reset' }))
    expect(screen.getByRole('combobox')).toHaveValue('')
    expect(screen.queryByText('✓ Colombo, Sri Lanka')).not.toBeInTheDocument()
  })

  it('keeps a picked port when the parent falls back to a default value', async () => {
    // Like the INTTRA leg ports: value={own || placeOfReceipt}
    function Fallback({ onChange }: { onChange: (code: string) => void }) {
      const [own, setOwn] = useState('DEHAM')
      return <PortCombobox value={own || 'LKCMB'} onChange={(code) => { onChange(code); setOwn(code) }} placeholder="POL" />
    }
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Fallback onChange={onChange} />)
    const input = screen.getByRole('combobox')
    expect(input).toHaveValue('DEHAM')
    await user.clear(input)
    await user.type(input, 'singap')
    // Our clear hands the parent's default back; it must not replace what the user is typing
    expect(input).toHaveValue('singap')
    await user.click(screen.getByRole('option', { name: 'SGSIN' }))
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('SGSIN'))
    expect(input).toHaveValue('SGSIN')
    expect(screen.getByText('✓ Singapore, Singapore')).toBeInTheDocument()
    expect(screen.queryByText('✓ Colombo, Sri Lanka')).not.toBeInTheDocument()

    // Typed text checked on blur also wins over the default
    await user.clear(input)
    await user.type(input, 'deham')
    await user.tab()
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('DEHAM'))
    expect(input).toHaveValue('DEHAM')
  })

  it('announces every message from one status region that is always present', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const region = screen.getByRole('status')
    expect(region).toBeEmptyDOMElement()
    await user.type(screen.getByRole('combobox'), 'deham{Enter}')
    await waitFor(() => expect(region).toHaveTextContent('✓ Hamburg, Germany'))
    // The same node, not a new one inserted already filled
    expect(region).toBeInTheDocument()
    expect(region).toHaveAttribute('role', 'status')
  })

  it('applies style to the root', () => {
    const { container } = render(<PortCombobox value="" onChange={() => {}} style={{ maxWidth: 200 }} />)
    expect(container.firstElementChild).toHaveStyle({ maxWidth: '200px' })
  })

  it('is named exactly by its Field label when aria-labelledby is given, not by the placeholder', () => {
    render(
      <Field label="Origin">
        {ids => <PortCombobox id={ids.id} aria-labelledby={ids['aria-labelledby']} value="" onChange={() => {}} placeholder="Origin port" />}
      </Field>,
    )
    expect(screen.getByRole('combobox', { name: 'Origin' })).toHaveAttribute('placeholder', 'Origin port')
    expect(screen.queryByRole('combobox', { name: 'Origin port' })).not.toBeInTheDocument()
  })

  it('takes aria-required, aria-invalid and aria-describedby from Field', () => {
    render(
      <Field label="Origin" required error="Pick one">
        {ids => <PortCombobox {...ids} value="" onChange={() => {}} />}
      </Field>,
    )
    const input = screen.getByRole('combobox', { name: 'Origin' })
    expect(input).toBeRequired()
    expect(input).not.toHaveAttribute('required')
    expect(input).toBeInvalid()
    expect(input).toHaveAccessibleDescription('Pick one')
  })

  it('keeps its own message beside a message from outside', async () => {
    const user = userEvent.setup()
    render(
      <>
        <PortCombobox aria-describedby="outside" aria-label="From" value="" onChange={() => {}} placeholder="Origin port" />
        <p id="outside">Required</p>
      </>,
    )
    const input = screen.getByRole('combobox', { name: 'From' })
    await user.type(input, 'LKCMB{Enter}')
    await waitFor(() => expect(input).toHaveAccessibleDescription('Required ✓ Colombo, Sri Lanka'))
  })
})
