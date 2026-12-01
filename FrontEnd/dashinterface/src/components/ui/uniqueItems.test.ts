import { describe, expect, it } from 'vitest'
import { uniqueItems } from '.'

describe('uniqueItems', () => {
  it('keeps the first item of each value, in order, with its label and description', () => {
    const items = [
      { value: 'CMB', description: 'Colombo' },
      { value: 'HAM', label: 'Hamburg' },
      { value: 'CMB', description: 'Repeated' },
    ]
    expect(uniqueItems(items)).toEqual([items[0], items[1]])
  })

  it('drops empty values, including a missing value from the API', () => {
    expect(uniqueItems([{ value: '' }, { value: null as unknown as string }, { value: 'Acme' }])).toEqual([{ value: 'Acme' }])
  })

  it('treats values that differ in case or spaces as different', () => {
    expect(uniqueItems([{ value: 'Acme' }, { value: 'acme' }, { value: 'Acme ' }])).toHaveLength(3)
  })

  it('does not change the list it is given', () => {
    const items = [{ value: 'a' }, { value: 'a' }]
    uniqueItems(items)
    expect(items).toHaveLength(2)
  })
})
