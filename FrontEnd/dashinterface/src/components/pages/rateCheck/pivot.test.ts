import { describe, expect, it } from 'vitest'
import type { AggregateRate, AggregateScheduleRatesResponse } from '../../../types'
import { parseAggKey, pivotEnrichedData } from './pivot'

const rate = (rate_id: number, container_type: string, value: number): AggregateRate => ({
  rate_id, lin_id: 1, origin: 'LKCMB', destination: 'DEHAM', container_type, rate: value, currency: 'USD',
  valid_from: '2026-12-01', valid_to: '2026-12-31', transit: '24', free_time: null, max_weight: null, note: null, special_remark: null,
})
const schedule = {
  schedule_id: 9102, scac: 'MSCU', lin_id: 1, liner_name: 'MSC', vessel_name: 'Vessel B', voyage_number: '610W',
  origin_unloc: 'LKCMB', destination_unloc: 'DEHAM', origin_departure_date: '2026-12-05T00:00:00',
  destination_arrival_date: '2026-12-29T00:00:00', total_duration: 24, schedule_type: 'Direct',
}

describe('pivotEnrichedData', () => {
  it('keeps a rate the backend repeats (same rate_id) once per rate type', () => {
    const data = {
      0: {
        schedule,
        tariff_rates: [rate(511, '20GP', 1500), rate(511, '20GP', 1500), rate(512, '20GP', 1550)],
        // The same id in another rate table is a different rate
        fak_rates: [rate(511, '20GP', 1400)],
        special_rate: [], vessel_by_vessel_rate: [], nac: [], contracted_rates: [],
      },
    } as unknown as AggregateScheduleRatesResponse
    const { rows } = pivotEnrichedData(data)
    const cells = Object.values(rows[0].rates).flatMap(byContainer => byContainer['20GP'] ?? [])
    expect(cells.map(c => `${c.rateTypeKey}:${c.rateId}`)).toEqual(['tariff_rates:511', 'tariff_rates:512', 'fak_rates:511'])
  })
})

describe('route rates', () => {
  const data = {
    9102: { schedule, tariff_rates: [rate(511, '20GP', 1500)], fak_rates: [], special_rate: [], vessel_by_vessel_rate: [], nac: [], contracted_rates: [] },
    route_rates: {
      tariff_rates: [rate(700, '40HC', 2100), rate(700, '40HC', 2100)], fak_rates: [rate(701, '20GP', 1300)],
      special_rate: [], vessel_by_vessel_rate: [], nac: [], contracted_rates: [],
    },
  } as unknown as AggregateScheduleRatesResponse

  it('adds the route-level rates as one "Route Rates" row after the schedules, once per rate', () => {
    const { rows, containerTypes, rateTypes } = pivotEnrichedData(data)
    expect(rows.map(r => r.scheduleId)).toEqual([9102, 'route_rates'])
    const route = rows[1]
    expect(route).toMatchObject({ linerName: 'Route Rates', vesselName: null, etd: null })
    expect(route.rates.Tariff['40HC'].map(c => c.rateId)).toEqual([700])
    expect(route.rates.FAK['20GP'].map(c => c.rateId)).toEqual([701])
    expect(containerTypes).toEqual(['20GP', '40HC'])
    expect(rateTypes).toEqual(['Tariff', 'FAK'])
  })

  it('leaves out an empty route_rates entry', () => {
    const empty = { route_rates: { tariff_rates: [], fak_rates: [], special_rate: [], vessel_by_vessel_rate: [], nac: [], contracted_rates: [] } } as unknown as AggregateScheduleRatesResponse
    expect(pivotEnrichedData(empty).rows).toEqual([])
  })

  it('reads selection keys: a route-level rate has no schedule_id', () => {
    expect(parseAggKey('9102:tariff_rates:511')).toEqual({ rateType: 'tariff_rates', rateId: 511, scheduleId: 9102 })
    expect(parseAggKey('route_rates:fak_rates:701')).toEqual({ rateType: 'fak_rates', rateId: 701 })
    expect(parseAggKey('route_rates:fak_rates:x')).toBeNull()
    expect(parseAggKey('9102:511')).toBeNull()
  })
})
