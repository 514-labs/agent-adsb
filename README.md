# ADS-B Flight Anomaly Monitor

Real-time military aircraft monitoring with AI-powered anomaly detection. Built on the [MooseStack](https://docs.fiveonefour.com/moosestack) `typescript-agent` template.

![Flight Anomaly Dashboard](images/agent-10.png)

## What it does

- **Ingests live ADS-B data** from [adsb.lol](https://api.adsb.lol/v2/mil) every 30 seconds (military aircraft)
- **Stores in ClickHouse** via MooseStack's `OlapTable` + `Stream` + `IngestApi` pipeline
- **Exposes a semantic query layer** using `defineQueryModel` with typed metrics, dimensions, and filters
- **Powers both the dashboard and the AI chat agent** from the same query model (single source of truth)
- **Traces every tool call** in Langfuse for full observability

The AI agent can identify emergency squawks (7500/7600/7700), rapid descents, unusual flight patterns, and explain what the data means.

Every interaction is traced in Langfuse with tool calls, token counts, and latency:

![Langfuse trace showing agent tool calls](images/agent-8.png)

## Quickstart

### Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) running
- Node.js >= 20
- pnpm 10.33+

### Install CLIs

```bash
bash -i <(curl -fsSL https://fiveonefour.com/install.sh) 514,moose
```

### Clone and start

```bash
git clone https://github.com/514-labs/agent-adsb.git
cd agent-adsb
pnpm install
pnpm env:prepare
```

### Configure

Edit `packages/web-app/.env.local`:

```bash
# Set your LLM provider
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...

# Optional: Langfuse tracing
LANGFUSE_PUBLIC_KEY=pk-lf-...
LANGFUSE_SECRET_KEY=sk-lf-...
LANGFUSE_BASE_URL=https://us.cloud.langfuse.com
```

### Run

```bash
pnpm dev:start
```

This starts ClickHouse, Redpanda, Temporal, the Moose service, and the Next.js web app. First run takes a minute for Docker containers.

Once ready:
- **Dashboard**: http://localhost:3000
- **Moose service**: http://localhost:4000
- **MCP tools**: http://localhost:4000/tools

Sign in as "NORAD Watch" and start asking questions:

- "How many military aircraft are in the air right now?"
- "Are there any emergency squawks or unusual activity?"
- "Show me aircraft with rapid descent rates."

Data starts flowing immediately via the polling workflow -- no seed step needed.

## Architecture

```
adsb.lol API ──30s poll──> Workflow ──> IngestApi ──> Stream ──> ClickHouse
                                                                     |
                                                          defineQueryModel
                                                         /              \
                                                   Dashboard        MCP Tool
                                                   (toSql)     (registerModelTools)
                                                                     |
                                                               AI Chat Agent
                                                                     |
                                                                 Langfuse
```

- **Data model**: `packages/moosestack-service/app/ingest/models.ts`
- **Polling workflow**: `packages/moosestack-service/app/workflows/poll-adsb.ts`
- **Semantic layer**: `packages/moosestack-service/app/semantic/aircraft-metrics.ts`
- **MCP server**: `packages/moosestack-service/app/mcp/server.ts`
- **Agent prompt**: `packages/agent-runtime/src/prompts/default-system.ts`
- **Dashboard**: `packages/web-app/src/app/page.tsx`

## Built with the tutorial

This app was built step-by-step following `TUTORIAL.md`, which validates the `typescript-agent` template end-to-end. The tutorial covers:

1. Setting up the coding agent harness (`moose harness init`)
2. Configuring Langfuse observability
3. Defining data models with ClickHouse best practices
4. Setting up a polling workflow for live data ingest
5. Building a semantic query layer
6. Customizing the AI agent
7. Wiring the dashboard to live data

See `TUTORIAL.md` for the full walkthrough with gotchas, internal notes, and template feedback.

## Key patterns demonstrated

- **Semantic layer as single source of truth**: Same `defineQueryModel` powers both the dashboard (`toSql`) and the chat agent (`registerModelTools`)
- **ClickHouse best practices**: Schema optimized per `clickhouse--best-practices` skill (cardinality ordering, defaults over nullable, LowCardinality)
- **Full observability**: Every chat interaction traced in Langfuse with tool calls, token counts, and latencies
- **Live data pipeline**: 30s polling workflow with field mapping and error handling
