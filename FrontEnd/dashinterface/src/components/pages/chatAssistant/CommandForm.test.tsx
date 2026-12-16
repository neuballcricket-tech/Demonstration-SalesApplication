import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CommandForm from './CommandForm'
import { QUICK_COMMANDS } from './commands'

const runCommand = vi.hoisted(() => vi.fn())
vi.mock('../../../api/assistant', () => ({ runCommand }))

const command = (id: string) => QUICK_COMMANDS.find(c => c.id === id)!

describe('CommandForm quotation pickers', () => {
  beforeEach(() => runCommand.mockReset())

  it('the send picker needs a quotation and a channel, then sends both', async () => {
    runCommand.mockResolvedValue({ result: { quotations: [{ quote_id: 12, inq_id: 10, status: 'saved', customer: 'Acme', origin: 'LKCMB' }] } })
    const onSubmit = vi.fn()
    const user = userEvent.setup()
    render(<CommandForm command={command('send_quotation')} busy={false} onSubmit={onSubmit} onClose={vi.fn()} />)
    expect(runCommand).toHaveBeenCalledWith('find_quotation', { status: 'saved', limit: 25 }, null)

    await user.click(await screen.findByRole('button', { name: /Quotation$/ }))
    await user.click(screen.getByRole('option', { name: '#Q12 Acme - inquiry #10 from LKCMB' }))
    expect(screen.getByRole('button', { name: 'Prepare' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: /Send by$/ }))
    await user.click(screen.getByRole('option', { name: 'WhatsApp' }))
    await user.click(screen.getByRole('button', { name: 'Prepare' }))
    expect(onSubmit).toHaveBeenCalledWith({ quote_id: 12, sent_via: 'whatsapp' },
      '/send quotation - #Q12 Acme - inquiry #10 from LKCMB by WhatsApp')
  })

  it('the new quotation picker lists quotable inquiries', async () => {
    runCommand.mockResolvedValue({ result: { inquiries: [{ inq_id: 10, customer: 'Acme', origin: 'LKCMB' }] } })
    const onSubmit = vi.fn()
    const user = userEvent.setup()
    render(<CommandForm command={command('new_quotation')} busy={false} onSubmit={onSubmit} onClose={vi.fn()} />)
    expect(runCommand).toHaveBeenCalledWith('quotable_inquiries', {}, null)
    await user.click(await screen.findByRole('button', { name: /Inquiry$/ }))
    await user.click(screen.getByRole('option', { name: '#10 Acme - from LKCMB' }))
    await user.click(screen.getByRole('button', { name: 'Prepare' }))
    expect(onSubmit).toHaveBeenCalledWith({ inq_id: 10 }, '/new quotation - #10 Acme - from LKCMB')
  })

  it('the answer picker lists sent quotations', async () => {
    runCommand.mockResolvedValue({ result: { quotations: [] } })
    render(<CommandForm command={command('quotation_answer')} busy={false} onSubmit={vi.fn()} onClose={vi.fn()} />)
    expect(runCommand).toHaveBeenCalledWith('find_quotation', { status: 'sent', limit: 25 }, null)
    await waitFor(() => expect(screen.getByText('No quotation is waiting for the customer.')).toBeInTheDocument())
  })
})
