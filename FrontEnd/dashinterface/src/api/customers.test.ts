import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiAddAssignment, apiEndAssignment, apiListAssignments } from './customers'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function stubFetch(response: Response) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => response)
  vi.stubGlobal('fetch', fetchMock)
  const call = () => {
    const [url, init] = fetchMock.mock.calls[0]
    return { path: String(url).replace(/^.*?(\/clients\/)/, '$1'), method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined }
  }
  return call
}

describe('customer owners API', () => {
  it('lists the owners of a customer', async () => {
    const call = stubFetch(json([{ assign_id: 1 }]))
    expect(await apiListAssignments(7)).toEqual([{ assign_id: 1 }])
    expect(call()).toEqual({ path: '/clients/clients/7/assignments', method: 'GET', body: undefined })
  })

  it('adds an owner with the given body', async () => {
    const call = stubFetch(json({ assign_id: 9 }, 201))
    await apiAddAssignment(7, { emp_id: 14, kind: 'cs', is_primary: false, valid_to: '2099-01-31T18:29:59.000Z', reason: 'leave cover' })
    expect(call()).toEqual({
      path: '/clients/clients/7/assignments', method: 'POST',
      body: { emp_id: 14, kind: 'cs', is_primary: false, valid_to: '2099-01-31T18:29:59.000Z', reason: 'leave cover' },
    })
  })

  it("rejects with the server's message and status when the add is refused", async () => {
    stubFetch(json({ detail: { error: 'invalid_assignee', message: 'Employee 14 is not an active member of CS' } }, 422))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(apiAddAssignment(7, { emp_id: 14, kind: 'cs' })).rejects.toMatchObject({
      message: expect.stringContaining('Employee 14 is not an active member of CS'), status: 422,
    })
  })

  it('ends an owner', async () => {
    const call = stubFetch(json({ assign_id: 2 }))
    await apiEndAssignment(7, 2)
    expect(call()).toEqual({ path: '/clients/clients/7/assignments/2/end', method: 'PATCH', body: {} })
  })
})
