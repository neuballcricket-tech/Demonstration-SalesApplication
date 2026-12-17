import { describe, expect, it } from 'vitest'
import { copyText } from './copyText'

describe('the text a reply copies as', () => {
  it('turns a table into tab-separated rows, so it pastes into a sheet or an email as columns', () => {
    expect(copyText('Fresh Corp has 2 bookings:\n\n| # | Status |\n|---|:---:|\n| **3** | release order received |\n| 1 | booked |'))
      .toBe('Fresh Corp has 2 bookings:\n\n#\tStatus\n3\trelease order received\n1\tbooked')
  })

  it('drops bold markers and escapes, and keeps everything else as written', () => {
    expect(copyText('**Booking 3** for A\\|B \\*Ltd\\*\n- one')).toBe('Booking 3 for A|B *Ltd*\n- one')
  })
})
