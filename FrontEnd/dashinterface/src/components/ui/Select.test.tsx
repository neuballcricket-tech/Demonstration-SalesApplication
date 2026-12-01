import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Field } from './Field'
import { Select, type Option, type OptionGroup, type SelectProps } from './Select'

const options: Option[] = [
  { value: 'air', label: 'Air Freight' },
  { value: 'ocean', label: 'Ocean Exports' },
  { value: 'road', label: 'Road Haulage', disabled: true },
]


describe('Select', () => {
  it("shows placeholder when value is ''", () => {
    render(<Select aria-label="Service" value="" onChange={() => {}} options={options} placeholder="Pick…" />)
    expect(screen.getByRole('button')).toHaveTextContent('Pick…')
  })

  it("shows '- Select -' for '' when no placeholder is given", () => {
    render(<Select aria-label="Service" value="" onChange={() => {}} options={options} />)
    expect(screen.getByRole('button')).toHaveTextContent('- Select -')
  })

  it('selects with mouse', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Select aria-label="Service" value="" onChange={onChange} options={options} placeholder="Pick…" />)
    await user.click(screen.getByRole('button'))
    await user.click(screen.getByRole('option', { name: 'Ocean Exports' }))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith('ocean')
  })

  it('selects with keyboard', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Select aria-label="Service" value="" onChange={onChange} options={options} placeholder="Pick…" />)
    await user.tab()
    expect(screen.getByRole('button')).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    await user.keyboard('{ArrowDown}{Enter}')
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith('ocean')
  })

  it('closes on Escape without onChange', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Select aria-label="Service" value="" onChange={onChange} options={options} placeholder="Pick…" />)
    await user.tab()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
    expect(onChange).not.toHaveBeenCalled()
  })

  it('is controlled', () => {
    const { rerender } = render(<Select aria-label="Service" value="" onChange={() => {}} options={options} placeholder="Pick…" />)
    rerender(<Select aria-label="Service" value="air" onChange={() => {}} options={options} placeholder="Pick…" />)
    expect(screen.getByRole('button')).toHaveTextContent('Air Freight')
  })

  it('works with state and shows the chosen label', async () => {
    const user = userEvent.setup()
    function Harness() {
      const [v, setV] = useState('')
      return <Select aria-label="Service" value={v} onChange={setV} options={options} placeholder="Pick…" />
    }
    render(<Harness />)
    await user.click(screen.getByRole('button'))
    await user.click(screen.getByRole('option', { name: 'Air Freight' }))
    expect(screen.getByRole('button')).toHaveTextContent('Air Freight')
  })

  it('keeps an unknown value: shows the raw string, no onChange, no throw', () => {
    const onChange = vi.fn()
    render(<Select aria-label="Service" value="LEGACY" onChange={onChange} options={options} placeholder="Pick…" />)
    expect(screen.getByRole('button')).toHaveTextContent('LEGACY')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not select a disabled option', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Select aria-label="Service" value="" onChange={onChange} options={options} />)
    await user.click(screen.getByRole('button'))
    const road = screen.getByRole('option', { name: 'Road Haulage' })
    expect(road).toHaveAttribute('aria-disabled', 'true')
    await user.click(road)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('disables the trigger with isDisabled', () => {
    render(<Select aria-label="Service" value="" onChange={() => {}} options={options} isDisabled />)
    expect(screen.getByRole('button')).toBeDisabled()
  })

  it('renders group headers when open', async () => {
    const groups: OptionGroup[] = [
      { label: 'Sea', options: [{ value: 'fcl', label: 'FCL' }] },
      { label: 'Sky', options: [{ value: 'air', label: 'Air' }] },
    ]
    const user = userEvent.setup()
    render(<Select aria-label="Mode" value="" onChange={() => {}} options={groups} />)
    await user.click(screen.getByRole('button'))
    expect(screen.getByText('Sea')).toBeInTheDocument()
    expect(screen.getByText('Sky')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'FCL' })).toBeInTheDocument()
  })

  it('has the shared control look and size modifier on the trigger; className goes on the root', () => {
    render(<Select aria-label="Service" value="" onChange={() => {}} options={options} controlSize="sm" className="extra" />)
    const btn = screen.getByRole('button')
    expect(btn).toHaveClass('ui-control', 'ui-control--sm', 'h-7', 'rounded-control')
    expect(btn.parentElement).toHaveClass('extra')
  })

  it('renders a visible label and an id on the trigger', () => {
    render(<Select label="Service" id="svc" value="" onChange={() => {}} options={options} />)
    expect(screen.getByRole('button', { name: /service/i })).toHaveAttribute('id', 'svc')
  })

  it('marks the trigger invalid', () => {
    render(<Select aria-label="Service" value="" onChange={() => {}} options={options} isInvalid />)
    const btn = screen.getByRole('button')
    expect(btn.parentElement).toHaveAttribute('data-invalid')
    expect(btn).toHaveClass('group-data-invalid:border-danger', 'group-data-invalid:focus-visible:border-danger')
  })

  it("lets users go back to '' through an empty-value option", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    const withAll: Option[] = [{ value: '', label: 'All' }, ...options]
    function Harness() {
      const [v, setV] = useState('air')
      return (
        <Select
          aria-label="Service"
          value={v}
          onChange={(x) => {
            onChange(x)
            setV(x)
          }}
          options={withAll}
          placeholder="Pick…"
        />
      )
    }
    render(<Harness />)
    expect(screen.getByRole('button')).toHaveTextContent('Air Freight')
    await user.click(screen.getByRole('button'))
    await user.click(screen.getByRole('option', { name: 'All' }))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith('')
    expect(screen.getByRole('button')).toHaveTextContent('All')
  })

  it("shows the empty option's label when value is '' and one exists", () => {
    render(<Select aria-label="S" value="" onChange={() => {}} options={[{ value: '', label: 'All' }, ...options]} placeholder="Pick…" />)
    expect(screen.getByRole('button')).toHaveTextContent('All')
  })

  it("shows the placeholder for '' when there is no empty option", () => {
    render(<Select aria-label="S" value="" onChange={() => {}} options={options} placeholder="- Select -" />)
    expect(screen.getByRole('button')).toHaveTextContent('- Select -')
  })

  it('is named by Field label and described by its hint', () => {
    render(
      <Field label="Liner" hint="Pick one">
        {(ids) => <Select {...ids} options={options} value="" onChange={() => {}} placeholder="- Select -" />}
      </Field>,
    )
    const btn = screen.getByRole('button', { name: /liner/i })
    expect(btn).toHaveAccessibleDescription('Pick one')
  })

  it('shows the invalid state from Field error', () => {
    render(
      <Field label="Liner" error="Required">
        {(ids) => <Select {...ids} options={options} value="" onChange={() => {}} />}
      </Field>,
    )
    const btn = screen.getByRole('button', { name: /liner/i })
    expect(btn.parentElement).toHaveAttribute('data-invalid')
    expect(btn).toHaveClass('group-data-invalid:border-danger')
    expect(btn).toHaveAccessibleDescription('Required')
  })

  it('does not force a pointer cursor on the trigger', () => {
    render(<Select aria-label="S" value="" onChange={() => {}} options={options} />)
    expect(screen.getByRole('button').className).not.toMatch(/cursor-/)
  })

  it('own label is uppercase and tracked', () => {
    render(<Select label="Service" value="" onChange={() => {}} options={options} />)
    expect(screen.getByText('Service')).toHaveClass('text-label', 'font-semibold', 'uppercase', 'tracking-label')
  })

  describe('repeated option values', () => {
    const open = async (list: SelectProps['options'], value = '') => {
      const user = userEvent.setup()
      const onChange = vi.fn()
      const view = render(<Select aria-label="S" value={value} onChange={onChange} options={list} placeholder="Pick…" />)
      await user.click(screen.getByRole('button'))
      return { user, onChange, ...view }
    }
    const labels = () => screen.getAllByRole('option').map((o) => o.textContent)
    const consoleSpies = () => [vi.spyOn(console, 'error').mockImplementation(() => {}), vi.spyOn(console, 'warn').mockImplementation(() => {})]
    const opt = (value: string, label = value): Option => ({ value, label })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('keeps the first of each, in order, without console noise', async () => {
      const spies = consoleSpies()
      const { user, onChange } = await open(['Asia', 'Europe', 'Africa', 'Asia', 'America', 'Europe'].map((v, i) => opt(v, `${v} ${i}`)))
      expect(labels()).toEqual(['Asia 0', 'Europe 1', 'Africa 2', 'America 4'])
      await user.click(screen.getByRole('option', { name: 'America 4' }))
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenCalledWith('America')
      for (const spy of spies) expect(spy).not.toHaveBeenCalled()
    })

    it('shows the first label of a repeated selected value', async () => {
      render(<Select aria-label="S" value="a" onChange={() => {}} options={[opt('a', 'First'), opt('a', 'Second')]} />)
      expect(screen.getByRole('button')).toHaveTextContent('First')
    })

    it("keeps the first option with value ''", async () => {
      await open([opt('', 'All'), opt('a', 'A'), opt('', 'None')])
      expect(labels()).toEqual(['All', 'A'])
    })

    it('keeps the first across groups, drops a group left with nothing, and allows repeated group labels', async () => {
      const spies = consoleSpies()
      await open([
        { label: 'Sea', options: [opt('fcl', 'FCL'), opt('lcl', 'LCL'), opt('fcl', 'FCL again')] },
        opt('lcl', 'LCL alone'),
        { label: 'Repeats', options: [opt('lcl', 'LCL again')] },
        { label: 'Sea', options: [opt('fcl', 'FCL third'), opt('roro', 'RoRo')] },
      ])
      expect(labels()).toEqual(['FCL', 'LCL', 'RoRo'])
      expect(screen.queryByText('Repeats')).not.toBeInTheDocument()
      expect(screen.getAllByText('Sea')).toHaveLength(2)
      for (const spy of spies) expect(spy).not.toHaveBeenCalled()
    })

    it('follows an option list that changes while open', async () => {
      const spies = consoleSpies()
      const { rerender } = await open([opt('a'), opt('b'), opt('a')])
      const show = (list: SelectProps['options']) =>
        rerender(<Select aria-label="S" value="" onChange={() => {}} options={list} placeholder="Pick…" />)
      expect(labels()).toEqual(['a', 'b'])
      show([opt('c'), opt('b'), opt('c'), opt('a'), opt('b')])
      expect(labels()).toEqual(['c', 'b', 'a'])
      show([{ label: 'G1', options: [opt('a')] }, { label: 'G2', options: [opt('a'), opt('d')] }])
      expect(labels()).toEqual(['a', 'd'])
      for (const spy of spies) expect(spy).not.toHaveBeenCalled()
    })
  })

  describe('required', () => {
    // A button cannot have aria-required, so the trigger says it in its description
    it('describes the trigger as required, after the hint, and changes nothing else', () => {
      const { container } = render(
        <Field label="Liner" required hint="Pick one">
          {(ids) => <Select {...ids} options={options} value="" onChange={() => {}} />}
        </Field>,
      )
      const btn = screen.getByRole('button', { name: '- Select - Liner' })
      expect(btn).toHaveAccessibleDescription('Pick one Required')
      expect(btn).not.toHaveAttribute('aria-required')
      expect(container.querySelector('[required]')).toBeNull()
    })

    it('works without Field and is silent when not required', () => {
      const { rerender } = render(<Select aria-label="S" aria-required options={options} value="" onChange={() => {}} />)
      expect(screen.getByRole('button')).toHaveAccessibleDescription('Required')
      rerender(<Select aria-label="S" options={options} value="" onChange={() => {}} />)
      expect(screen.getByRole('button')).not.toHaveAccessibleDescription()
    })
  })
})
