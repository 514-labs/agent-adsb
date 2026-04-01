# ADS-B Flight Anomaly Agent — Spec

## What it does

A single agent that continuously monitors live ADS-B military aircraft data and **proactively alerts on anomalous flight behavior**. Not a chatbot — it *acts* on its own by detecting patterns that warrant attention and pushing structured alerts.

## Data source

- **adsb.lol `/v2/mil`** polled every 30s (already built in the reference repo at `~/code/demo/blog-aircraft-demo`)
- Fields that matter for anomaly detection: `hex`, `flight`, `alt_baro`, `gs`, `baro_rate`, `squawk`, `emergency`, `lat`, `lon`, `track`, `nav_modes` (approach flag), `category`

## What counts as anomalous

The agent evaluates recent data windows and flags:

1. **Emergency squawks** — any aircraft broadcasting emergency/lifeguard/minfuel/nordo/unlawful/downed
2. **Rapid descent** — `baro_rate` below a threshold (e.g., < -3000 ft/min) outside normal approach
3. **Unusual loitering** — same `hex` appearing in a tight geographic radius over an extended time window (circling/holding pattern)
4. **Sudden disappearance** — aircraft that was consistently reporting and then drops off (no data points for N polls)
5. **Squawk changes** — aircraft changing squawk code mid-flight (especially to 7500/7600/7700)

## Agent loop

1. **Poll** — on each new data batch (every 30s), run anomaly detection queries against the last N minutes of data in ClickHouse
2. **Classify** — LLM evaluates flagged aircraft with context (what type, where, recent track history) and assigns severity + likely explanation
3. **Alert** — write structured alert records (aircraft, anomaly type, severity, LLM explanation, timestamp) to an alerts table
4. **Expose** — alerts queryable via MCP tool + REST API, viewable in the web app

## Why this hits the hackathon rubric

- **Observability**: every detection decision traced in Langfuse — what the agent saw, why it flagged it, cost per evaluation cycle
- **Evals**: seed known anomalous patterns (inject a 7700 squawk, a rapid descent), verify the agent catches them
- **Resilience**: what happens when adsb.lol is down? when ClickHouse is slow? when the LLM is unreachable? graceful degradation
- **Security**: readonly ClickHouse queries, no write access from the agent except to the alerts table
- **Cost transparency**: know the cost per 30s evaluation cycle, optimize prompt to minimize tokens while maintaining detection quality

## Moose primitives needed

### Existing (from reference repo `~/code/demo/blog-aircraft-demo`)

- `AircraftTrackingData` / `AircraftTrackingProcessed` models
- Ingest pipeline (raw stream -> transform -> processed stream -> ClickHouse tables)
- Connector polling adsb.lol `/v2/mil` every 30s
- `aircraftMetrics` query model
- MCP tools (`query_clickhouse`, `get_data_catalog`, `query_aircraft_metrics`)
- Web app with chat UI

### New (to build)

- `FlightAlert` data model + OlapTable (anomaly type, severity, hex, flight, lat, lon, explanation, timestamp)
- Anomaly detection workflow — scheduled, runs detection queries against recent data window, calls LLM to classify, writes alerts
- Alert query model (`defineQueryModel`) + MCP tool for querying alerts
- Alert REST API endpoint
- Alert display in web app (live feed / dashboard panel)
- Langfuse tracing on every detection cycle
- Eval harness — seed known anomalies, assert agent catches them

## Reference

- Reference repo: `~/code/demo/blog-aircraft-demo`
- ADS-B data API: `https://api.adsb.lol/v2/mil`
- Hackathon: "Reliable Agents" — EU-C ISV SA community, Munich, 1-2 April 2026
- Scoring: Idea (40%) + Architecture (60% — observability, evals, resilience, security, state mgmt, engineering quality)
