import { describe, expect, it } from 'vitest'
import { flag, MSC_ROWS, review, reviewRow, sheet } from '../../../test/rateUploadReview'
import {
  checkItems, confirmTargets, containerColumns, differences, fixCount, formatDate, routeLines, sharedValues, visibleLines,
  type CheckItem,
} from './reviewModel'

const plain = (items: CheckItem[]) => items.map(({ kind, code, text, count }) => ({ kind, code, text, count }))

describe('sharedValues', () => {
  it('returns what every included rate has in common', () => {
    expect(sharedValues(MSC_ROWS)).toEqual({ currency: 'USD', validFrom: '2026-12-14', validTo: '2027-01-15' })
  })

  it('says nothing is shared when the included rates differ, and ignores rates left out', () => {
    const rows = [...MSC_ROWS, reviewRow({ row_id: 6, currency: 'EUR', valid_to: '2027-01-31' })]
    expect(sharedValues(rows)).toEqual({ currency: null, validFrom: '2026-12-14', validTo: null })
    expect(sharedValues([...MSC_ROWS, reviewRow({ row_id: 6, currency: 'EUR', decision: 'exclude' })]).currency).toBe('USD')
  })
})

describe('routeLines and containerColumns', () => {
  it('puts each route on one line with its containers as cells', () => {
    const lines = routeLines(MSC_ROWS)
    expect(lines.map(l => `${l.originText} to ${l.destinationText}`)).toEqual(['Colombo to Jebel Ali', 'Colombo to Nhava Sheva', 'Colombo to Felixstowe'])
    expect(lines[0].cells['20GP'].map(r => r.rate)).toEqual([620])
    expect(lines[0].cells['40HC'].map(r => r.rate)).toEqual([980])
    expect(lines[2].cells['20GP']).toBeUndefined()
    expect(lines.some(l => l.needsLook)).toBe(false)          // new routes and price changes are routine checks
  })

  it('marks a route that needs a look: a problem, or a check that is not routine, on a rate that is included', () => {
    const lines = routeLines([
      reviewRow({ row_id: 1, flags: [flag('validity_missing', 'block')] }),
      reviewRow({ row_id: 2, destination: 'INNSA', destination_text: 'Nhava Sheva', flags: [flag('hc_gap', 'confirm')] }),
      reviewRow({ row_id: 3, destination: 'GBFXT', destination_text: 'Felixstowe', flags: [flag('hc_gap', 'confirm', 6)] }),
      reviewRow({ row_id: 4, destination: 'NLRTM', destination_text: 'Rotterdam', decision: 'exclude', flags: [flag('cell_mismatch', 'block')] }),
    ])
    expect(lines.map(l => [l.needsLook, l.hasLeftOut])).toEqual([[true, false], [true, false], [false, false], [false, true]])
  })

  it('stacks two rates for the same route and container, and keeps rates without a known container', () => {
    const rows = [...MSC_ROWS,
      reviewRow({ row_id: 6, container_raw: '40HC', container_type: '40HC', rate: 1000, valid_from: '2027-01-16', valid_to: '2027-01-31' }),
      reviewRow({ row_id: 7, container_raw: 'OFT 45', container_type: null, rate: 1300 })]
    const lines = routeLines(rows)
    expect(lines[0].cells['40HC'].map(r => r.rate)).toEqual([980, 1000])
    expect(lines[0].cells['OFT 45'].map(r => r.rate)).toEqual([1300])
    expect(containerColumns(lines)).toEqual(['20GP', '40HC', 'OFT 45'])
  })

  it('keeps routes apart by sheet, routing, inland place, cargo and vessel, and says so', () => {
    const rows = [reviewRow({ row_id: 1 }), reviewRow({ row_id: 2, sheet_id: 4 }), reviewRow({ row_id: 3, routing: 'via SGSIN', dest_place: 'Dubai' }),
      reviewRow({ row_id: 4, cargo_type: 'reefer' }), reviewRow({ row_id: 5, vessel: 'MSC ANNA' })]
    expect(routeLines(rows).map(l => [l.sheetId, l.via])).toEqual([
      [3, null], [4, null], [3, 'via SGSIN · inland Dubai'], [3, 'reefer'], [3, 'vessel MSC ANNA']])
  })
})

describe('visibleLines', () => {
  const many = Array.from({ length: 30 }, (_, i) => reviewRow({ row_id: i + 1, destination: `XX${i}`, destination_text: `Port ${i}`,
    flags: i === 25 ? [flag('port_unresolved', 'block')] : [], decision: i === 3 ? 'exclude' : 'include' }))

  it('never hides a route that needs a look, however long the list', () => {
    const { lines, hidden } = visibleLines(routeLines(many), 'all', 10)
    expect(lines.map(l => l.destinationText)).toEqual([...Array.from({ length: 10 }, (_, i) => `Port ${i}`), 'Port 25'])
    expect(hidden).toBe(19)
  })

  it('shows only the routes that need a look, or only those with a rate left out', () => {
    expect(visibleLines(routeLines(many), 'look', 10).lines.map(l => l.destinationText)).toEqual(['Port 25'])
    expect(visibleLines(routeLines(many), 'out', 10).lines.map(l => l.destinationText)).toEqual(['Port 3'])
  })
})

describe('differences and formatDate', () => {
  it('names only what a rate has that the others do not', () => {
    const shared = sharedValues(MSC_ROWS)
    expect(differences(MSC_ROWS[0], shared)).toEqual([])
    expect(differences(reviewRow({ currency: 'EUR', valid_from: '2027-01-16', valid_to: '2027-01-31' }), shared))
      .toEqual(['16 Jan 2027 → 31 Jan 2027', 'EUR'])
    expect(formatDate('2026-12-14')).toBe('14 Dec 2026')
    expect(formatDate(null)).toBe('?')
  })
})

describe('checkItems, confirmTargets and fixCount', () => {
  it('lists problems first, then what to check, in plain words, for included rates only', () => {
    const r = review({
      rows: [...MSC_ROWS,
        reviewRow({ row_id: 6, flags: [flag('validity_missing', 'block', null, 'No validity dates')] }),
        reviewRow({ row_id: 7, decision: 'exclude', flags: [flag('cell_mismatch', 'block')] }),
        reviewRow({ row_id: 8, flags: [flag('new_lane', 'confirm', 6), flag('currency_assumed', 'info', null, 'Currency not stated; USD assumed')] })],
      sheets: [sheet({ flags: [flag('unclaimed_numbers', 'confirm', null, 'Numbers inside a rate table were not extracted')] })],
    })
    expect(plain(checkItems(r))).toEqual([
      { kind: 'fix', code: 'validity_missing', text: 'No validity dates', count: 1 },
      { kind: 'check', code: 'new_lane', text: '4 new rates: no earlier rate on the route', count: 4 },
      { kind: 'check', code: 'price_change', text: '1 price change since the last upload', count: 1 },
      { kind: 'check', code: 'unclaimed_numbers', text: 'Numbers inside a rate table were not extracted', count: 1 },
      { kind: 'note', code: 'currency_assumed', text: 'Currency not stated; USD assumed', count: 1 },
    ])
  })

  it('describes a check on several rates in general words, not with one rate\'s details', () => {
    const r = review({ rows: [
      reviewRow({ row_id: 1, flags: [flag('hc_gap', 'confirm', null, '40HC 2,000 vs 40GP 1,500')] }),
      reviewRow({ row_id: 2, flags: [flag('hc_gap', 'confirm', null, '40HC 2,400 vs 40GP 1,600')] }),
      reviewRow({ row_id: 3, flags: [flag('price_breaks_pattern', 'confirm', null, 'Moved +50, the rest moved +100')] }),
    ] })
    expect(plain(checkItems(r))).toEqual([
      { kind: 'check', code: 'hc_gap', text: '40HC and 40GP differ by 25% or more (2 rates)', count: 2 },
      { kind: 'check', code: 'price_breaks_pattern', text: 'Moved +50, the rest moved +100', count: 1 },
    ])
  })

  it('tells a currency change apart from a price change', () => {
    const r = review({ rows: [MSC_ROWS[1], reviewRow({ row_id: 9, change_kind: 'changed', delta: null, prev_rate: 900, rate: 980,
      change_group: 'Pasted text|currency', flags: [flag('price_change', 'confirm', null, 'Currency changed EUR -> USD')] })] })
    expect(plain(checkItems(r)).map(i => i.text)).toEqual(['1 price change since the last upload', '1 currency change: check the currency'])
  })

  it('names the sheet of a sheet warning when the workbook has several', () => {
    const r = review({ sheets: [sheet({ sheet_name: 'MED', flags: [flag('has_images', 'confirm', null, 'Sheet contains images')] }),
      sheet({ sheet_id: 4, sheet_name: 'NEUR', flags: [flag('has_images', 'confirm', null, 'Sheet contains images')] })] })
    expect(plain(checkItems(r)).filter(i => i.code === 'has_images').map(i => i.text)).toEqual(['MED: Sheet contains images', 'NEUR: Sheet contains images'])
    expect(new Set(checkItems(r).map(i => i.key)).size).toBe(checkItems(r).length)
  })

  it('confirms exactly what was shown: included rows with an open check, and open sheet checks', () => {
    const r = review({
      rows: [...MSC_ROWS, reviewRow({ row_id: 6, decision: 'exclude' }), reviewRow({ row_id: 7, flags: [flag('new_lane', 'confirm', 6)] })],
      sheets: [sheet({ flags: [flag('unclaimed_numbers', 'confirm'), flag('has_images', 'confirm', 6)] }),
        sheet({ sheet_id: 9, status: 'skipped', flags: [flag('suspicious_text', 'confirm')] })],
    })
    expect(confirmTargets(r)).toEqual({ rowIds: [1, 2, 3, 4, 5], sheetFlags: [{ sheet_id: 3, flag_code: 'unclaimed_numbers' }] })
  })

  it('counts what must be fixed before saving', () => {
    expect(fixCount(review())).toBe(0)
    expect(fixCount(review({
      rows: [...MSC_ROWS, reviewRow({ row_id: 6, flags: [flag('validity_missing', 'block')] }),
        reviewRow({ row_id: 7, decision: 'exclude', flags: [flag('cell_mismatch', 'block')] })],
      sheets: [sheet({ status: 'failed', flags: [flag('sheet_unreadable', 'block')] })],
    }))).toBe(2)
  })
})
