// ==================== TRACKING EVENTS (Track & Trace) ====================

export interface TrackingEventDateTime {
  dateValue: string        // e.g. "202611032000" (CCYYMMDDHHMM)
  dateFormat: string       // e.g. "CCYYMMDDHHMM"
}

export interface TrackingEventLocation {
  locationName: string | null
  countryName: string | null
  unLocode: string | null
  countryCode: string | null
}

export interface TrackingTransportationDate {
  transportationDateType: string    // "ActualDepartureDate" | "EstimatedArrivalDate" | "EstimatedDepartureDate" etc.
  transportationDateTime: TrackingEventDateTime
}

export interface TrackingTransportationDetail {
  transportationLocationType: string    // "PortOfLoad" | "PortOfDischarge"
  transportationLocationCode: string | null
  transportationDates: TrackingTransportationDate[]
}

export interface TrackingEvent {
  carrierScac: string | null
  carrierBookingReference: string | null
  billOfLadingNumber: string | null
  inttraBookingReference: string | null
  equipmentReference: string | null
  equipmentSizeTypeCode: string | null
  equipmentSizeTypeDescription: string | null
  sealNumber: string | null
  eventTypeCode: string                    // "VD" | "AE" | "I" | "EE" etc.
  eventTypeDescription: string             // "Vessel Departure" | "Vessel Load" | "Gate In" | "Gate Out (Empty)"
  eventDateTime: TrackingEventDateTime
  eventLocation: TrackingEventLocation
  eventClassifierCode: string | null       // "ACT" = actual, "EST" = estimated
  emptyIndicatorCode: string | null        // "L" = loaded, "E" = empty
  emptyIndicatorCodeDescription: string | null  // "Full" | "Empty"
  vesselName: string | null
  vesselIMONumber: string | null
  voyageNumber: string | null
  lastKnownCoordinates: unknown | null
  transportationDetails: TrackingTransportationDetail[]
  comments: string | null
}

export interface TrackingContainer {
  events: TrackingEvent[]
  carrierScac: string | null
  billOfLadingNumber: string | null
  carrierBookingReference: string | null
  inttraBookingReference: string | null
  equipmentReference: string | null
  equipmentSizeTypeCode: string | null
  equipmentSizeTypeDescription: string | null
  sealNumber: string | null
  latestEventLocationCode: string | null
  latestEventLocation: TrackingEventLocation | null
  latestEventDateTime: TrackingEventDateTime | null
}
