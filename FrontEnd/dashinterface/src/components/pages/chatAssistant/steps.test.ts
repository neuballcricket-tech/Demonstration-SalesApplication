import { describe, expect, it } from 'vitest'
import { applyStepEvent, stepText, type AgentStep } from './steps'

const run = (events: Parameters<typeof applyStepEvent>[1][]) => events.reduce<AgentStep[]>(applyStepEvent, [])

describe('agent steps', () => {
  it('a step runs until its own tool event ends it', () => {
    const steps = run([
      { event: 'step', data: { id: 'a', name: 'find_customers', status: 'running' } },
      { event: 'step', data: { id: 'b', name: 'list_liners', status: 'running' } },
      { event: 'tool', data: { id: 'a', name: 'find_customers', status: 'ok' } },
    ])
    expect(steps.map(s => [s.id, s.status])).toEqual([['a', 'ok'], ['b', 'running']])
  })

  it('a failed step keeps its reason', () => {
    const [step] = run([
      { event: 'step', data: { id: 'a', name: 'create_customer', status: 'running' } },
      { event: 'tool', data: { id: 'a', name: 'create_customer', status: 'customer_exists' } },
    ])
    expect(step).toMatchObject({ status: 'error', error: 'customer_exists' })
    expect(stepText(step, 'New customer')).toBe('New customer: customer exists')
  })

  it('a card or picker ends the step that made it; a turn error fails it', () => {
    const start = { event: 'step', data: { id: 'a', name: 'create_inquiry', status: 'running' } } as const
    const card = run([start, { event: 'action_proposed', data: { action: {} as never } }])
    expect(card[0].status).toBe('ok')
    expect(run([start, { event: 'error', data: { error: 'turn_failed', message: 'x' } }])[0].status).toBe('error')
  })

  it('says what each step was about, so repeated steps can be told apart', () => {
    const steps = run([
      { event: 'step', data: { id: 'a', name: 'resolve_port', status: 'running', about: 'CMB' } },
      { event: 'step', data: { id: 'b', name: 'resolve_port', status: 'running', about: 'Rotterdam' } },
      { event: 'tool', data: { id: 'a', name: 'resolve_port', status: 'ok' } },
      { event: 'tool', data: { id: 'b', name: 'resolve_port', status: 'port_not_found' } },
    ])
    expect(steps.map(s => stepText(s, 'Resolve port'))).toEqual(['Matched the port · CMB', 'Resolve port · Rotterdam: port not found'])
    expect(stepText({ id: 'c', name: 'find_rates', status: 'running', about: 'LKCMB → DEHAM' }, 'Find rates')).toBe('Finding rates · LKCMB → DEHAM')
  })

  it('a tool event without a step (an older backend) is still listed', () => {
    expect(run([{ event: 'tool', data: { name: 'find_rates', status: 'ok' } }])).toEqual([{ id: 'find_rates', name: 'find_rates', status: 'ok' }])
  })

  it('says what is happening, then what happened; unknown tools use their label', () => {
    const step: AgentStep = { id: 'a', name: 'find_customers', status: 'running' }
    expect(stepText(step, 'Find customers')).toBe('Looking up customers')
    expect(stepText({ ...step, status: 'ok' }, 'Find customers')).toBe('Looked up customers')
    expect(stepText({ ...step, name: 'new_tool' }, 'New tool')).toBe('New tool')
  })

  it('every form the chat fills reads the same: filling, then filled', () => {
    for (const name of ['fill_customer_form', 'fill_inquiry_form', 'fill_rates_search_form', 'fill_rate_text_form']) {
      expect(stepText({ id: 'a', name, status: 'running', about: 'acme' }, name)).toBe('Filling the form · acme')
      expect(stepText({ id: 'a', name, status: 'ok' }, name)).toBe('Filled the form')
    }
  })
})
