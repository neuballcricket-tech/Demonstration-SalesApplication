import { describe, expect, it } from 'vitest'
import type { AssistantAction } from '../../../api/assistant'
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

describe('a chat in the list', () => {
  it('is named by its first message; a chat started from a command reads as the command', () => {
    expect(chatTitle({ conv_id: 1, title: 'show Acme\'s inquiries' })).toBe("show Acme's inquiries")
    expect(chatTitle({ conv_id: 2, title: '/new_booking' })).toBe('/new booking')
    expect(chatTitle({ conv_id: 3, title: null })).toBe('Chat #3')
  })
})
