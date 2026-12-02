import type { OceanSchedule, AggregateScheduleRatesResponse } from '../types'
import { get, post } from './client'

// ---------------------------------------------------------------------------
// Ocean Schedules (INTTRA)
// ---------------------------------------------------------------------------

/** Map a single snake_case schedule row from the backend into camelCase OceanSchedule. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapSchedule(r: any): OceanSchedule {
  return {
    scac:                    r.scac ?? null,
    carrierName:             r.carrier_name ?? r.carrierName ?? null,
    serviceName:             r.service_name ?? r.serviceName ?? null,
    vesselName:              r.vessel_name ?? r.vesselName ?? null,
    voyageNumber:            r.voyage_number ?? r.voyageNumber ?? null,
    imoNumber:               r.imo_number ?? r.imoNumber ?? null,
    originUnloc:             r.origin_unloc ?? r.originUnloc ?? null,
    originCountry:           r.origin_country ?? r.originCountry ?? null,
    originCityName:          r.origin_city_name ?? r.originCityName ?? null,
    originSubdivision:       r.origin_subdivision ?? r.originSubdivision ?? null,
    originTerminal:          r.origin_terminal ?? r.originTerminal ?? null,
    destinationUnloc:        r.destination_unloc ?? r.destinationUnloc ?? null,
    destinationCountry:      r.destination_country ?? r.destinationCountry ?? null,
    destinationCityName:     r.destination_city_name ?? r.destinationCityName ?? null,
    destinationSubdivision:  r.destination_subdivision ?? r.destinationSubdivision ?? null,
    destinationTerminal:     r.destination_terminal ?? r.destinationTerminal ?? null,
    originDepartureDate:     r.origin_departure_date ?? r.originDepartureDate ?? null,
    destinationArrivalDate:  r.destination_arrival_date ?? r.destinationArrivalDate ?? null,
    estimatedTerminalCutoff: r.estimated_terminal_cutoff ?? r.estimatedTerminalCutoff ?? null,
    terminalCutoff:          r.terminal_cutoff ?? r.terminalCutoff ?? null,
    bkCutoff:                r.bk_cutoff ?? r.bkCutoff ?? null,
    siCutoff:                r.si_cutoff ?? r.siCutoff ?? null,
    hazBkCutoff:             r.haz_bk_cutoff ?? r.hazBkCutoff ?? null,
    vgmCutoff:               r.vgm_cutoff ?? r.vgmCutoff ?? null,
    reeferCutoff:            r.reefer_cutoff ?? r.reeferCutoff ?? null,
    totalDuration:           r.total_duration ?? r.totalDuration ?? null,
    scheduleType:            r.schedule_type ?? r.scheduleType ?? null,
    allowsRORO:              r.allows_roro ?? r.allowsRORO ?? null,
    allowsBreakbulk:         r.allows_breakbulk ?? r.allowsBreakbulk ?? null,
    scheduleSource:          r.schedule_source ?? r.scheduleSource ?? null,
    createdDate:             r.created_date ?? r.createdDate ?? null,
    legs:                    r.legs ?? null,
    linId:                   r.lin_id ?? r.linId ?? null,
    sch_id:                  r.schedule_id ?? r.sch_id,
  }
}

/** Search ocean schedules via the INTTRA integration endpoint. */
export function apiSearchSchedules(params: {
  scac: string             // required - comma-separated carrier SCAC codes
  originPort: string
  destinationPort: string
  searchDate: string       // required - ISO date string (YYYY-MM-DD)
  searchDateType?: 'ByDepartureDate'
  weeksOut?: number
  directOnly?: boolean
}): Promise<OceanSchedule[]> {
  const qs = new URLSearchParams()
  qs.set('scac', params.scac)
  qs.set('originPort', params.originPort)
  qs.set('destinationPort', params.destinationPort)
  qs.set('searchDate', params.searchDate)
  qs.set('searchDateType', params.searchDateType ?? 'ByDepartureDate')
  if (params.weeksOut != null) qs.set('weeksOut', String(params.weeksOut))
  if (params.directOnly != null) qs.set('directOnly', String(params.directOnly))
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return get<any[]>(`/inquiries/schedules?${qs.toString()}`, 90_000).then(rows => rows.map(mapSchedule))
}

/** Fetch all schedules already stored in the database. */
export function apiGetAllSchedules(): Promise<OceanSchedule[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return get<any[]>('/inquiries/schedules/all').then(rows => rows.map(mapSchedule))
}

/** Fetch all saved schedules with their matched rates (enriched view). */
export function apiGetAllAggregateRates(): Promise<AggregateScheduleRatesResponse> {
  return get<AggregateScheduleRatesResponse>('/inquiries/schedules/enriched')
}

/** Fetch enriched schedule+rates with optional client/inquiry/port-pair filters. */
export function apiGetEnrichedScheduleRates(params?: {
  cli_id?: number; inq_id?: number; port_pair?: string;
  cargo_ready_date?: string; weeks_out?: number; direct_only?: boolean;
  scac?: string;
}): Promise<AggregateScheduleRatesResponse> {
  const qs = new URLSearchParams()
  if (params?.cli_id != null) qs.append('cli_id', String(params.cli_id))
  if (params?.inq_id != null) qs.append('inq_id', String(params.inq_id))
  if (params?.port_pair) qs.append('port_pair', params.port_pair)
  if (params?.cargo_ready_date) qs.append('cargo_ready_date', params.cargo_ready_date)
  if (params?.weeks_out != null) qs.append('weeks_out', String(params.weeks_out))
  if (params?.direct_only) qs.append('direct_only', 'true')
  const scac = params?.scac?.trim().toUpperCase()
  if (scac) qs.set('scac', scac)
  const query = qs.toString()
  return get<AggregateScheduleRatesResponse>(`/inquiries/schedules/enriched${query ? `?${query}` : ''}`)
}

/** Bulk search ocean schedules for multiple port pairs via POST /schedules/bulk. */
export function apiSearchSchedulesBulk(params: {
  scacs: string
  portPairs: { originPort: string; destinationPort: string }[]
  searchDate: string
  weeksOut: number
  directOnly?: boolean
}): Promise<OceanSchedule[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return post<any[]>('/inquiries/schedules/bulk', {
    scacs: params.scacs,
    portPairs: params.portPairs,
    searchDate: params.searchDate,
    searchDateType: 'ByDepartureDate',
    weeksOut: params.weeksOut,
    directOnly: params.directOnly ?? false,
  }, 90_000).then(pairs => {  // 90s - INTTRA external API can be slow
    const all: OceanSchedule[] = []
    for (const pair of pairs) {
      // Backend returns flat schedule objects directly in pair.schedules
      const schedules = Array.isArray(pair.schedules) ? pair.schedules : []
      for (const s of schedules) all.push(mapSchedule(s))
    }
    return all
  })
}

/** Save selected ocean schedules to the DB. Returns array of inserted schedule_id values. */
export function apiSaveSchedules(schedules: OceanSchedule[]): Promise<number[]> {
  const payload = schedules.map(s => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const obj: Record<string, any> = {
      scac: s.scac,
      lin_id: s.linId,
      service_name: s.serviceName,
      vessel_name: s.vesselName,
      voyage_number: s.voyageNumber,
      imo_number: s.imoNumber,
      origin_unloc: s.originUnloc,
      origin_country: s.originCountry,
      origin_city_name: s.originCityName,
      origin_subdivision: s.originSubdivision,
      origin_terminal: s.originTerminal,
      destination_unloc: s.destinationUnloc,
      destination_country: s.destinationCountry,
      destination_city_name: s.destinationCityName,
      destination_subdivision: s.destinationSubdivision,
      destination_terminal: s.destinationTerminal,
      origin_departure_date: s.originDepartureDate,
      destination_arrival_date: s.destinationArrivalDate,
      estimated_terminal_cutoff: s.estimatedTerminalCutoff,
      terminal_cutoff: s.terminalCutoff,
      bk_cutoff: s.bkCutoff,
      si_cutoff: s.siCutoff,
      haz_bk_cutoff: s.hazBkCutoff,
      vgm_cutoff: s.vgmCutoff,
      reefer_cutoff: s.reeferCutoff,
      total_duration: s.totalDuration,
      schedule_type: s.scheduleType,
      allows_roro: s.allowsRORO,
      allows_breakbulk: s.allowsBreakbulk,
      schedule_source: s.scheduleSource,
      created_date: s.createdDate,
      legs: s.legs,
    }
    // Strip null/undefined values so the backend doesn't reject required int fields
    for (const key of Object.keys(obj)) {
      if (obj[key] == null) delete obj[key]
    }
    return obj
  })
  return post<number[]>('/inquiries/schedules', payload, 60_000)  // 60s - a large selection can exceed the 15s default
}
