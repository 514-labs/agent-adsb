# ADS-B Flight Anomaly Agent

## Purpose

The primary goal is to **test the `typescript-agent` template and flesh out the tutorial** at `/Users/johananottensooser/code/moose/apps/framework-docs-v2/content/guides/production-ready-analytics-agent/`. The ADS-B anomaly agent is the concrete example we're building through the tutorial steps.

As we build, we're validating that the template works end-to-end and capturing what's missing, broken, or unclear. The working tutorial draft is `TUTORIAL.md` in this directory — update it with real commands, gotchas, and details as you go. The finished version will feed back into the docs PR at `moose` repo branch `chris1/pmm-1176-guide-build-a-production-ready-data-agent-hackathon`.

Secondary goal: this is also prep for the "Reliable Agents" hackathon (Munich, 1-2 April 2026) — if the tutorial works, someone should be able to follow it and build this agent in a day.

Read `SPEC.md` for the full agent spec. Read `TUTORIAL.md` for the build steps — fill it in as you go.

## Project setup

This project uses the `typescript-agent` template (pnpm monorepo):

```
packages/
├── moosestack-service/   # Moose backend — data models, ingest, APIs, MCP tools
├── web-app/              # Next.js frontend — chat UI, alert display
├── agent-runtime/        # Agent orchestration, prompts, stream creation
├── agent-contracts/      # Shared types across packages
└── agent-observability-langfuse/  # Langfuse tracing
```

Scaffold with: `moose harness init`

## Key commands

- `pnpm install` — install deps
- `pnpm env:prepare` — create .env.local files from examples
- `pnpm dev:start` — start everything (Docker required)
- `pnpm dev:moose` / `pnpm dev:web` — start services separately
- `moose ls` — list tables, streams, APIs
- `moose query "SQL"` — run ClickHouse queries
- `moose logs` — view dev server logs

## Data source

- **API**: `https://api.adsb.lol/v2/mil` (military aircraft, no auth required)
- **Poll interval**: every 30s via Moose Workflow
- **Reference implementation**: `~/code/demo/blog-aircraft-demo` has working models, connector, transform, query model, and MCP tools for this exact data source. Copy patterns from there, adapt to the `typescript-agent` template structure.

## Key reference files in the demo repo

| What | Path in `~/code/demo/blog-aircraft-demo` |
|---|---|
| Data models | `packages/moosestack-service/app/datamodels/models.ts` |
| Ingest pipeline | `packages/moosestack-service/app/ingest/aircraft.ts` |
| Connector/workflow | `packages/moosestack-service/app/connectors/fetch_and_ingest_military_aircraft.ts` |
| Transform function | `packages/moosestack-service/app/functions/process_aircraft.ts` |
| Query model | `packages/moosestack-service/app/query-models/aircraft-metrics.ts` |
| MCP tools | `packages/moosestack-service/app/apis/mcp.ts` |
| AGENTS.md | `AGENTS.md` (full dev guide for the template) |

## What to build (in order)

1. **Data pipeline** — AircraftTrackingData model, ingest, connector polling adsb.lol, transform to processed
2. **FlightAlert model** — anomaly type, severity, hex, flight, lat, lon, LLM explanation, timestamp
3. **Anomaly detection workflow** — scheduled, queries recent data, flags anomalies, LLM classifies, writes alerts
4. **Alert exposure** — query model, MCP tool, REST API, web app display
5. **Production hardening** — Langfuse traces per detection cycle, evals with seeded anomalies, resilience handling

## Anomaly types to detect

1. Emergency squawks (7500/7600/7700 or emergency field != 'none')
2. Rapid descent (baro_rate < -3000 ft/min outside normal approach)
3. Unusual loitering (same hex in tight geographic radius over extended window)
4. Sudden disappearance (aircraft drops off after consistent reporting)
5. Squawk changes mid-flight (especially to emergency codes)

## Hackathon context

- **Event**: "Reliable Agents" — Munich, 1-2 April 2026
- **Scoring**: Idea 40% + Architecture 60%
- **Architecture scoring**: observability, evals, resilience, security, state management, engineering quality
- Every detection decision should be traceable in Langfuse
- Must handle failure gracefully (data source down, LLM unreachable, ClickHouse slow)
- Know cost per detection cycle
