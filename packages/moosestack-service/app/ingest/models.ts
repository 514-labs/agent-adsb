import {
  type ClickHouseDefault,
  ClickHouseEngines,
  IngestApi,
  type LowCardinality,
  OlapTable,
  Stream,
} from "@514labs/moose-lib";

// Raw aircraft tracking data from adsb.lol /v2/mil API
//
// Schema decisions guided by clickhouse--best-practices skill:
// - Per `schema-pk-cardinality-order`: hex (low cardinality ~500) before polled_at (high cardinality)
// - Per `schema-types-avoid-nullable`: ClickHouseDefault for fields where '' or 0 is a sensible default;
//   optional (Nullable) only where NULL is semantically meaningful (e.g. lat/lon = no position fix)
// - Per `schema-types-lowcardinality`: type, emergency, category, squawk have <10K unique values
// - Per `insert-async-small-batches`: IngestApi → Stream → OlapTable uses Kafka buffering
export interface AircraftTrackingData {
  // Identifiers
  hex: string; // ICAO 24-bit transponder code
  type: string & LowCardinality & ClickHouseDefault<"''">; // adsb_icao, mlat, etc.
  flight: string & ClickHouseDefault<"''">; // Callsign
  r: string & ClickHouseDefault<"''">; // Registration
  t: string & ClickHouseDefault<"''">; // Aircraft type code

  // Position — Nullable because NULL = no position fix (semantic)
  lat?: number;
  lon?: number;
  alt_baro?: number; // Barometric altitude (feet)
  alt_geom?: number; // Geometric altitude (feet)

  // Movement — Nullable because NULL = sensor not reporting (semantic)
  gs?: number; // Ground speed (knots)
  track?: number; // Track angle (degrees)
  baro_rate?: number; // Vertical rate (ft/min) — key for rapid descent detection
  geom_rate?: number;

  // Squawk & emergency
  squawk: string & LowCardinality & ClickHouseDefault<"''">; // Transponder code
  emergency: string & LowCardinality & ClickHouseDefault<"'none'">; // none, general, lifeguard, minfuel, nordo, unlawful, downed

  // Navigation
  category: string & LowCardinality & ClickHouseDefault<"''">; // Aircraft category (A1-A7, etc.)
  nav_heading?: number;
  nav_altitude_mcp?: number;
  nav_altitude_fms?: number;

  // Signal metadata
  alert: number & ClickHouseDefault<"0">; // Alert flag
  spi: number & ClickHouseDefault<"0">; // Special position indicator
  messages: number & ClickHouseDefault<"0">; // Message count
  seen: number & ClickHouseDefault<"0">; // Seconds since last message
  rssi?: number; // Signal strength

  // Ingestion metadata
  polled_at: Date; // When we polled the API
}

export const AircraftTrackingTable = new OlapTable<AircraftTrackingData>(
  "aircraft_tracking",
  {
    engine: ClickHouseEngines.MergeTree,
    // Per `schema-pk-cardinality-order`: low cardinality (hex ~500) before high (polled_at)
    // Per `schema-pk-prioritize-filters`: hex + time range are our primary query patterns
    orderByFields: ["hex", "polled_at"],
  },
);

export const AircraftTrackingStream = new Stream<AircraftTrackingData>(
  "aircraft_tracking",
  {
    destination: AircraftTrackingTable,
  },
);

export const AircraftTrackingIngestApi = new IngestApi<AircraftTrackingData>(
  "aircraft_tracking",
  {
    destination: AircraftTrackingStream,
  },
);
