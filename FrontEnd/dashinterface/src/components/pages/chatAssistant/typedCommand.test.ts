import { describe, expect, it } from 'vitest'
import { menuFilter, typedCommand } from './commands'

const ids = ['find_customer', 'find_inquiry', 'new_inquiry']

describe('commands typed in the message box', () => {
  it('reads a typed lookup and its text', () => {
    expect(typedCommand('/find inquiry acme', ids)).toEqual({ command: 'find_inquiry', query: 'acme' })
    expect(typedCommand('  /Find  Inquiry  ACME  exports ', ids)).toEqual({ command: 'find_inquiry', query: 'ACME exports' })
    expect(typedCommand('/find customer fresh', ids)).toEqual({ command: 'find_customer', query: 'fresh' })
    expect(typedCommand('/find inquiry', ids)).toEqual({ command: 'find_inquiry', query: '' })
  })

  it('leaves anything else for the AI', () => {
    expect(typedCommand('/find inquiryacme', ids)).toBeNull()
    expect(typedCommand('find inquiry acme', ids)).toBeNull()
    expect(typedCommand('/new inquiry acme', ids)).toBeNull()
    expect(typedCommand('/find customer acme', ['find_inquiry'])).toBeNull()        // not this role's command
    expect(typedCommand('/find inquiry acme\nand more', ids)).toBeNull()
  })
})

describe('when the command menu opens from typing', () => {
  it('opens on a leading slash and filters by what follows', () => {
    expect(menuFilter('/')).toBe('')
    expect(menuFilter('/fin')).toBe('fin')
    expect(menuFilter('/find in')).toBe('find in')
  })

  it('stays closed for ordinary text and for a command already being typed with its text', () => {
    expect(menuFilter('hello')).toBeNull()
    expect(menuFilter('')).toBeNull()
    expect(menuFilter('/find inquiry ')).toBeNull()
    expect(menuFilter('/find inquiry acme')).toBeNull()
    expect(menuFilter('/x\ny')).toBeNull()
  })
})
