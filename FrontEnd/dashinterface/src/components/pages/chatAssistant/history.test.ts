import { describe, expect, it } from 'vitest'
import type { AssistantAction, SavedMessage } from '../../../api/assistant'
import { formatResult } from './commands'
import { chatTitle, threadFromConversation } from './history'

const action = (id: number, at: string): AssistantAction & { proposed_at: string } => ({
  action_id: id, conv_id: 4, tool_name: 'create_inquiry', args: {}, status: 'executed', result: null, error: null,
  preview: { title: 'New inquiry', fields: [] } as unknown as AssistantAction['preview'], expires_at: at, proposed_at: at,
})

describe('a saved chat, opened again', () => {
  it('rebuilds the thread in time order: messages as written, replies formatted, cards where they were proposed', () => {
    const thread = threadFromConversation({
      conv_id: 4, title: 'new inquiry for Acme',
      messages: [
        { msg_id: 1, role: 'user', content: 'new inquiry for Acme', created_at: '2026-12-15T10:00:00Z' },
        { msg_id: 2, role: 'assistant', content: 'Prepared **inquiry**; confirm below.', created_at: '2026-12-15T10:00:05Z' },
        { msg_id: 3, role: 'user', content: 'thanks', created_at: '2026-12-15T10:01:00Z' },
      ],
      actions: [action(9, '2026-12-15T10:00:04Z')],
    })
    expect(thread.map(m => [m.role, m.content, m.actions?.map(a => a.action_id) ?? null, m.markdown ?? false])).toEqual([
      ['user', 'new inquiry for Acme', null, false],
      ['assistant', '', [9], false],
      ['assistant', 'Prepared **inquiry**; confirm below.', null, true],
      ['user', 'thanks', null, false],
    ])
    expect(new Set(thread.map(m => m.id)).size).toBe(4)
  })
})

const msg = (msg_id: number, role: 'user' | 'assistant', content: string | null, at: string, extra?: unknown): SavedMessage =>
  ({ msg_id, role, content, created_at: at, ...(extra ? { extra: extra as SavedMessage['extra'] } : {}) })

describe('a reopened chat shows what its bubbles showed', () => {
  it('a reply keeps its steps, ticked off, and the question it asked, answered by the next message', () => {
    const [, reply] = threadFromConversation({
      conv_id: 4, title: 'rates', actions: [],
      messages: [
        msg(1, 'user', 'here are the rates', '2026-12-16T10:00:00Z'),
        msg(2, 'assistant', 'Which carrier sent these?', '2026-12-16T10:00:05Z', { events: [
          { event: 'step', data: { id: 'c1', name: 'list_liners', status: 'running' } },
          { event: 'tool', data: { id: 'c1', name: 'list_liners', status: 'ok' } },
          { event: 'step', data: { id: 'c2', name: 'ask_user', status: 'running' } },
          { event: 'choice', data: { pick: 'carrier', question: 'Which carrier?', options: [{ value: '4', label: 'ONE' }] } },
        ] }),
        msg(3, 'user', 'ONE', '2026-12-16T10:00:20Z'),
      ],
    })
    expect(reply.steps?.map(s => [s.name, s.status])).toEqual([['list_liners', 'ok'], ['ask_user', 'ok']])
    expect(reply.choice).toMatchObject({ question: 'Which carrier?', picked: 'ONE' })
    expect(reply.content).toBe('Which carrier sent these?')
  })

  it('a question nobody answered yet can still be answered', () => {
    const [reply] = threadFromConversation({
      conv_id: 4, title: 'x', actions: [],
      messages: [msg(2, 'assistant', null, '2026-12-16T10:00:05Z', { events: [
        { event: 'choice', data: { pick: 'answer', question: 'Which one?', options: [] } },
      ] })],
    })
    expect(reply.choice?.picked).toBeUndefined()
  })

  it('a reply that failed shows its error as it did', () => {
    const [reply] = threadFromConversation({
      conv_id: 4, title: 'x', actions: [],
      messages: [msg(2, 'assistant', 'Looking.', '2026-12-16T10:00:05Z', { events: [
        { event: 'step', data: { id: 'c1', name: 'find_rates', status: 'running' } },
        { event: 'error', data: { error: 'turn_failed', message: 'Something went wrong; nothing was saved' } },
      ] })],
    })
    expect(reply.content).toBe('Looking.\n\nSomething went wrong; nothing was saved')
    expect(reply.variant).toBe('danger')
    expect(reply.steps?.[0].status).toBe('error')
  })

  it('a booking form the AI opened comes back, marked sent once its card was proposed', () => {
    const form = { form: 'new_booking', inq_id: 3, customer: 'Acme', values: {}, options: [], commodities: [] }
    const open = (actions: (AssistantAction & { proposed_at: string })[]) => threadFromConversation({
      conv_id: 4, title: 'x', actions,
      messages: [msg(2, 'assistant', 'Here is the form.', '2026-12-16T10:00:05Z', { events: [{ event: 'form', data: form }] })],
    }).find(m => m.form)
    expect(open([])).toMatchObject({ form, formSent: false })
    expect(open([{ ...action(9, '2026-12-16T10:02:00Z'), tool_name: 'create_booking' }])?.formSent).toBe(true)
  })

  it('a quotation form, new or answer, is marked sent once its card was proposed', () => {
    for (const [form, tool] of [
      [{ form: 'new_quotation', inq_id: 10, customer: 'Acme', origin: 'LKCMB', containers: [], values: { acceptance_deadline: '2026-12-30', options: [] } }, 'create_quotation'],
      [{ form: 'quotation_answer', quote_id: 12, inq_id: 10, customer: 'Acme', containers: [] }, 'record_quotation_answer'],
    ] as const) {
      const open = (actions: (AssistantAction & { proposed_at: string })[]) => threadFromConversation({
        conv_id: 4, title: 'x', actions,
        messages: [msg(2, 'assistant', null, '2026-12-16T10:00:05Z', { command: 'quotation_draft', result: form })],
      }).find(m => m.form)
      expect(open([])).toMatchObject({ form, formSent: false })
      expect(open([{ ...action(9, '2026-12-16T10:02:00Z'), tool_name: tool }])?.formSent).toBe(true)
    }
  })

  it('a quick lookup comes back as the line the user saw and its result, drawn as it was', () => {
    const result = { customers: [{ cli_id: 1, name: 'Acme Exports Ltd' }], count: 1, close_match: false }
    const thread = threadFromConversation({
      conv_id: 4, title: '/find customer acme', actions: [],
      messages: [
        msg(1, 'user', '/find customer acme', '2026-12-16T10:00:00Z'),
        msg(2, 'assistant', null, '2026-12-16T10:00:00Z', { command: 'find_customer', result }),
      ],
    })
    expect(thread.map(m => [m.role, m.content, m.markdown ?? false])).toEqual([
      ['user', '/find customer acme', false],
      ['assistant', formatResult('find_customer', result), true],
    ])
  })

  it('a lookup result too large to keep says so', () => {
    const [reply] = threadFromConversation({
      conv_id: 4, title: 'x', actions: [],
      messages: [msg(2, 'assistant', null, '2026-12-16T10:00:00Z', { command: 'find_rates', too_large: true })],
    })
    expect(reply.content).toBe('This result was too large to keep. Run the command again to see it.')
  })

  it('a lookup that opened a form brings the form back', () => {
    const form = { form: 'release_message', booking_id: 3, values: { message: 'Released.' } }
    const [reply] = threadFromConversation({
      conv_id: 4, title: 'x', actions: [],
      messages: [msg(2, 'assistant', null, '2026-12-16T10:00:00Z', { command: 'release_message', result: form })],
    })
    expect(reply).toMatchObject({ content: '', form })
  })
})

describe('a chat in the list', () => {
  it('is named by its first message; a chat started from a command reads as the command', () => {
    expect(chatTitle({ conv_id: 1, title: 'show Acme\'s inquiries' })).toBe("show Acme's inquiries")
    expect(chatTitle({ conv_id: 2, title: '/new_booking' })).toBe('/new booking')
    expect(chatTitle({ conv_id: 3, title: null })).toBe('Chat #3')
  })
})
