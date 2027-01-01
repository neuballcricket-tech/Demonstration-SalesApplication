import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { usePagination } from './usePagination'

const rows = Array.from({ length: 1000 }, (_, index) => index + 1)

describe('usePagination', () => {
  it('pages through all loaded rows and resets when the page size changes', () => {
    const { result } = renderHook(() => usePagination(rows))
    expect(result.current.pageItems).toEqual(rows.slice(0, 25))
    expect(result.current.pageCount).toBe(40)
    act(() => result.current.setPage(40))
    expect(result.current.pageItems).toEqual(rows.slice(975))
    act(() => result.current.setPageSize(100))
    expect(result.current.page).toBe(1)
    expect(result.current.pageItems).toEqual(rows.slice(0, 100))
  })

  it('resets for new filters even when the result count stays the same', () => {
    const { result, rerender } = renderHook(({ key }) => usePagination(rows, key), {
      initialProps: { key: 'all' },
    })
    act(() => result.current.setPage(3))
    rerender({ key: 'new filter' })
    expect(result.current.page).toBe(1)
    expect(result.current.startIndex).toBe(0)
  })

  it('clamps after deletion and stays on that page when rows return', () => {
    const { result, rerender } = renderHook(({ items }) => usePagination(items), {
      initialProps: { items: rows.slice(0, 51) },
    })
    act(() => result.current.setPage(3))
    rerender({ items: rows.slice(0, 50) })
    expect(result.current.page).toBe(2)
    rerender({ items: rows.slice(0, 51) })
    expect(result.current.page).toBe(2)
    rerender({ items: [] })
    expect(result.current.page).toBe(1)
    expect(result.current.pageItems).toEqual([])
    expect(result.current.endIndex).toBe(0)
  })
})
