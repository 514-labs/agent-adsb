import {
  defineQueryModel,
  sql,
  count,
  countDistinct,
} from "@514labs/moose-lib";
import { AircraftTrackingTable } from "../ingest/models";

export const aircraftMetrics = defineQueryModel({
  name: "query_aircraft_metrics",
  description:
    "Military aircraft tracking metrics: total tracked, average speed/altitude, " +
    "emergency count, descent rates. Data from ADS-B transponder messages polled every 30 seconds. " +
    "Filterable by hex (ICAO address), emergency status (none/general/lifeguard/minfuel/nordo/unlawful/downed), " +
    "squawk code (7500=hijack, 7600=radio failure, 7700=emergency), category, and time range.",

  table: AircraftTrackingTable,

  dimensions: {
    hex: { column: "hex", description: "ICAO 24-bit transponder code (unique aircraft identifier)" },
    flight: { column: "flight", description: "Callsign (e.g. FZJTC, DUKE01)" },
    aircraftType: { column: "t", description: "ICAO aircraft type code (e.g. H60=Black Hawk, C130=Hercules, F16=F-16, KC35=KC-135, P8=P-8 Poseidon)" },
    emergency: { column: "emergency", description: "Emergency status: none, general, lifeguard, minfuel, nordo, unlawful, downed" },
    category: { column: "category", description: "Aircraft size class (A1=light, A5=heavy, A7=rotorcraft)" },
    squawk: { column: "squawk", description: "Transponder code (7500=hijack, 7600=radio failure, 7700=emergency)" },
    minute: { expression: sql.fragment`toStartOfMinute(polled_at)`, as: "minute", description: "Group by minute" },
    hour: { expression: sql.fragment`toStartOfHour(polled_at)`, as: "hour", description: "Group by hour" },
    day: { expression: sql.fragment`toDate(polled_at)`, as: "day", description: "Group by day" },
  },

  metrics: {
    totalAircraft: {
      agg: countDistinct(AircraftTrackingTable.columns.hex),
      as: "totalAircraft",
    },
    totalDatapoints: {
      agg: count(),
      as: "totalDatapoints",
    },
    avgGroundSpeed: {
      agg: sql.fragment`avg(gs)`,
      as: "avgGroundSpeed",
    },
    avgAltitude: {
      agg: sql.fragment`avg(alt_baro)`,
      as: "avgAltitude",
    },
    maxAltitude: {
      agg: sql.fragment`max(alt_baro)`,
      as: "maxAltitude",
    },
    minBaroRate: {
      agg: sql.fragment`min(baro_rate)`,
      as: "minBaroRate",
      description: "Most negative vertical rate — useful for detecting rapid descents",
    },
    emergencyCount: {
      agg: sql.fragment`countDistinct(CASE WHEN emergency != 'none' AND emergency != '' THEN hex ELSE NULL END)`,
      as: "emergencyCount",
    },
    firstSeen: {
      agg: sql.fragment`min(polled_at)`,
      as: "firstSeen",
    },
    lastSeen: {
      agg: sql.fragment`max(polled_at)`,
      as: "lastSeen",
    },
  },

  filters: {
    hex: { column: "hex", operators: ["eq", "in"] as const },
    flight: { column: "flight", operators: ["eq", "in"] as const },
    emergency: { column: "emergency", operators: ["eq", "in"] as const },
    squawk: { column: "squawk", operators: ["eq", "in"] as const },
    category: { column: "category", operators: ["eq", "in"] as const },
    polledAt: { column: "polled_at", operators: ["gte", "lte"] as const },
  },

  sortable: [
    "totalAircraft",
    "totalDatapoints",
    "avgGroundSpeed",
    "minute",
    "hour",
    "day",
  ] as const,

  defaults: {
    metrics: ["totalAircraft", "totalDatapoints", "emergencyCount"],
    limit: 100,
    maxLimit: 1000,
  },
});
