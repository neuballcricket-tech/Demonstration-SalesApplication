// ==================== OCEAN SCHEDULE (INTTRA) ====================

export interface OceanSchedule {
  scac: string | null
  carrierName: string | null
  serviceName: string | null
  vesselName: string | null
  voyageNumber: string | null
  imoNumber: string | null
  originUnloc: string | null
  originCountry: string | null
  originCityName: string | null
  originSubdivision: string | null
  originTerminal: string | null
  destinationUnloc: string | null
  destinationCountry: string | null
  destinationCityName: string | null
  destinationSubdivision: string | null
  destinationTerminal: string | null
  originDepartureDate: string | null
  destinationArrivalDate: string | null
  estimatedTerminalCutoff: string | null
  terminalCutoff: string | null
  bkCutoff: string | null
  siCutoff: string | null
  hazBkCutoff: string | null
  vgmCutoff: string | null
  reeferCutoff: string | null
  totalDuration: number | null
  scheduleType: string | null          // 'direct' | 'transshipment'
  allowsRORO: boolean | null
  allowsBreakbulk: boolean | null
  scheduleSource: string | null
  createdDate: string | null
  legs: unknown[] | null
  // Liner FK - present in search results when matched to a known liner
  linId?: number | null
  // DB primary key - present when fetched from our DB (completed-for-quoting), absent from live search
  sch_id?: number
}

/** Snake-case payload shape for POST /rate-requests selected_schedules */
export interface SchedulePayload {
  scac: string | null
  lin_id?: number | null
  service_name: string | null
  vessel_name: string | null
  voyage_number: string | null
  origin_unloc: string | null
  origin_city_name: string | null
  destination_unloc: string | null
  destination_city_name: string | null
  origin_departure_date: string | null
  destination_arrival_date: string | null
  terminal_cutoff: string | null
  bk_cutoff: string | null
  si_cutoff: string | null
  vgm_cutoff: string | null
  total_duration: number | null
  schedule_type: string | null
  legs: unknown[] | null
}

export function toSchedulePayload(s: OceanSchedule): SchedulePayload {
  return {
    scac: s.scac,
    lin_id: s.linId ?? 1,
    service_name: s.serviceName,
    vessel_name: s.vesselName,
    voyage_number: s.voyageNumber,
    origin_unloc: s.originUnloc,
    origin_city_name: s.originCityName,
    destination_unloc: s.destinationUnloc,
    destination_city_name: s.destinationCityName,
    origin_departure_date: s.originDepartureDate,
    destination_arrival_date: s.destinationArrivalDate,
    terminal_cutoff: s.terminalCutoff,
    bk_cutoff: s.bkCutoff,
    si_cutoff: s.siCutoff,
    vgm_cutoff: s.vgmCutoff,
    total_duration: s.totalDuration,
    schedule_type: s.scheduleType,
    legs: s.legs,
  }
}

// ==================== VESSEL SCHEDULES ====================
export interface VesselSchedule {
  id: string
  vessel_name: string
  voyage_number: string
  schedule_type: 'FCL' | 'CONSOL' | 'BOTH'
  pol: string
  eta_pol: string
  etd_pol: string
  routing_type: 'DIRECT' | 'TRANSSHIPMENT'
  final_pod: string
  eta_fpod: string
  remarks: string
  agent: string
  created_at: string
  created_by: number
}
