import { Task, Workflow } from "@514labs/moose-lib";

const ADSB_MIL_URL = "https://api.adsb.lol/v2/mil";
const INGEST_URL = "http://localhost:4000/ingest/aircraft_tracking";

interface AdsbApiResponse {
  ac: Array<Record<string, unknown>>;
  total: number;
  now: number;
}

const pollAdsbTask = new Task<void, void>("poll-adsb", {
  run: async () => {
    const polledAt = new Date().toISOString();

    // Fetch military aircraft data
    const response = await fetch(ADSB_MIL_URL);
    if (!response.ok) {
      throw new Error(
        `adsb.lol API returned ${response.status}: ${response.statusText}`,
      );
    }

    const data: AdsbApiResponse = await response.json();
    const aircraft = data.ac;

    if (!aircraft || aircraft.length === 0) {
      console.log("[poll-adsb] No aircraft in response");
      return;
    }

    // Map API fields to our model and POST to ingest endpoint
    const records = aircraft.map((ac) => ({
      hex: ac.hex as string,
      type: ac.type ?? "",
      flight: typeof ac.flight === "string" ? ac.flight.trim() : "",
      r: ac.r ?? "",
      t: ac.t ?? "",
      lat: ac.lat ?? null,
      lon: ac.lon ?? null,
      alt_baro:
        typeof ac.alt_baro === "number" ? ac.alt_baro
        : ac.alt_baro === "ground" ? 0
        : null,
      alt_geom: ac.alt_geom ?? null,
      gs: ac.gs ?? null,
      track: ac.track ?? null,
      baro_rate: ac.baro_rate ?? null,
      geom_rate: ac.geom_rate ?? null,
      squawk: ac.squawk ?? "",
      emergency: ac.emergency ?? "none",
      category: ac.category ?? "",
      nav_heading: ac.nav_heading ?? null,
      nav_altitude_mcp: ac.nav_altitude_mcp ?? null,
      nav_altitude_fms: ac.nav_altitude_fms ?? null,
      alert: ac.alert ?? 0,
      spi: ac.spi ?? 0,
      messages: ac.messages ?? 0,
      seen: ac.seen ?? 0,
      rssi: ac.rssi ?? null,
      polled_at: polledAt,
    }));

    // Batch POST to ingest API
    const ingestResponse = await fetch(INGEST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(records),
    });

    if (!ingestResponse.ok) {
      const body = await ingestResponse.text();
      throw new Error(`Ingest failed ${ingestResponse.status}: ${body}`);
    }

    console.log(
      `[poll-adsb] Ingested ${records.length} aircraft at ${polledAt}`,
    );
  },
  retries: 1,
  timeout: "30s",
});

export const pollAdsbWorkflow = new Workflow("poll-adsb", {
  startingTask: pollAdsbTask,
  schedule: "@every 30s",
  retries: 1,
  timeout: "1m",
});
