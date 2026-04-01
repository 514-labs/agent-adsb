# Working Draft: Build a Production-Ready ADS-B Anomaly Agent

> Non-visible working document. Follows the structure of the production-ready analytics agent guide, with the ADS-B flight anomaly agent as the concrete example.

## 1. Set Up the Coding Agent Harness

### Install CLIs

Install the Moose and 514 CLIs:

```bash
bash -i <(curl -fsSL https://fiveonefour.com/install.sh) 514,moose
```

This installs both `514` and `moose` to `~/.local/bin/`. Verify with `514 --version` and `moose --version`.

### Initialize the project

Interactive mode:

```bash
moose harness init
```

The wizard asks for project name, template (select **typescript-agent**), coding agent(s), and optional remote ClickHouse.

Non-interactive mode:

```bash
moose harness init <project-name> typescript-agent
```

This auto-detects your coding agent(s) and installs LSP by default. Optional flags:
- `--agent claude-code` — target specific agents instead of auto-detecting (repeatable, e.g. `--agent claude-code --agent cursor`). Valid agents: `claude-code`, `cursor`, `vscode`, `copilot-cli`, `codex`, `zed`, and others.
- `--no-lsp` — skip MooseStack LSP installation
- `--no-fail-already-exists` — initialize into an existing directory

The harness init does more than plain `moose init` — it also installs 514 agent skills, configures MCP for your coding agent(s), and sets up the MooseStack LSP.

### Validate the harness

After initialization, verify the three pieces the harness installed:

**Skills** — In Claude Code, run `/skills` to list available skills. You should see the 514 skills:
- `514--cli`
- `514--debug`
- `514--perf-optimize`
- `514--production-rollout-plan`
- `clickhouse--best-practices`

Skills are installed globally at `~/.claude/skills/`. You can also check with `ls ~/.claude/skills/`.

**MCP tools** — In Claude Code, run `/mcp` to see configured MCP servers. You should see `moose-dev` listed. The moose-dev MCP tools (e.g. `query_olap`, `get_logs`, `get_issues`) become available once the Moose dev server is running.

**LSP** — Check that the MooseStack LSP is installed with `which moosestack-lsp` or `moosestack-lsp --version`. The LSP provides autocomplete and diagnostics for Moose data models in supported editors.

> **Gotcha**: Skills and MCP config may be picked up by Claude Code without a restart, but if you don't see them, try restarting your coding agent session.

### Project structure

This creates a pnpm monorepo with skills, MCP configs, and LSP configured for your coding agent(s):

```
packages/
├── moosestack-service/   # Moose backend — data models, ingest, APIs, MCP tools
├── web-app/              # Next.js frontend — chat UI, alert display
├── agent-runtime/        # Agent orchestration, prompts, stream creation
├── agent-contracts/      # Shared types across packages
└── agent-observability-langfuse/  # Langfuse tracing
```

### Install dependencies and prepare environment

```bash
pnpm install
pnpm env:prepare
```

`pnpm env:prepare` creates `.env.local` files from the checked-in `.env.example` files, generates a random `AUTH_SECRET`, and creates a local RSA keypair for the built-in tenant JWT flow.

### Configure your LLM provider

Edit `packages/web-app/.env.local` and set your provider credentials. The template supports three providers:

**Anthropic** (default):

```bash
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
# ANTHROPIC_MODEL_ID=claude-haiku-4-5  # optional, defaults to claude-haiku-4-5
```

Get an API key at: https://console.anthropic.com/settings/keys

**OpenAI**:

```bash
AI_PROVIDER=openai
OPENAI_API_KEY=sk-...
# OPENAI_MODEL_ID=gpt-4o-mini  # optional
```

Get an API key at: https://platform.openai.com/api-keys

**AWS Bedrock**:

```bash
AI_PROVIDER=bedrock
AWS_REGION=us-east-1
BEDROCK_MODEL_ID=anthropic.claude-3-5-sonnet-20241022-v2:0
```

Bedrock uses your AWS credentials rather than an API key. Provide credentials via one of:
- `AWS_PROFILE` — use a named profile from `~/.aws/credentials`
- `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY` (+ optional `AWS_SESSION_TOKEN`)

You must have model access enabled in the AWS console for your chosen region. Go to **Amazon Bedrock → Model access** in the AWS Console and request access to the Claude models.

> **Note**: When authoring custom MCP tools for Bedrock-backed chats, prefer `z.string()` with explicit allowed-value descriptions over `z.enum()` — Bedrock's tool-schema compatibility is stricter than Anthropic/OpenAI.

<!-- INTERNAL NOTE for @callicles: Old moose-cli processes survive container kills and hold port 4000. 
`kill` doesn't work (needs `kill -9`). When re-initializing a project, users may hit "Port 4000 already in use" 
even after killing Docker containers. Consider having moose dev check for stale processes on startup. -->

### Start the dev server

```bash
pnpm dev:start
```

This checks for Docker (or Finch), starts ClickHouse, the Moose service, and the Next.js web app. Requires Docker Desktop or Docker Engine running. This is a long-running process — keep it running in its own terminal.

In Docker Desktop, you should see a `moosestack-service` container group with 8 sub-containers (~1.6GB memory total):

![Docker containers after pnpm dev:start](images/docker-containers.png)

Once ready, you should see:
- **Moose service**: http://localhost:4000
- **MCP endpoint**: http://localhost:4000/tools
- **Web app**: http://localhost:3000

### Seed starter data and verify

Open http://localhost:3000 — you should see the landing page with a "Choose a tenant" panel showing two demo tenants (ACME Fleet and Globex Mobility). You can sign in now, but the dashboard and chat will be empty.

![Landing page with tenant picker](images/agent-2.png)

Seed the starter data first. In a separate terminal:

```bash
pnpm seed
```

This runs `moose query -f` against `seed/tenant_knowledge.sql` to insert demo data (2 knowledge records per tenant). The dashboard and chat use this data to demonstrate the template's features. When you customize the app, you'll either replace the seed data or remove it in favor of a live data source.

Then verify:
- Sign in as one of the demo tenants by clicking "Sign In" next to ACME Fleet or Globex Mobility on the landing page (this uses the local mock OIDC flow — no real credentials needed)
- The dashboard shows tenant-scoped metrics for the signed-in tenant

![Dashboard after sign-in with seeded data](images/agent-3.png)

- Try the chat — ask something like "Summarize the highest-priority signals for this tenant." or "Tell me about high priority events"
- `moose ls` shows tables in the terminal

![Chat panel showing single-agent response with semantic query tools](images/agent-4.png)

- Sign out and sign in as the other tenant — you should see different data, demonstrating tenant-scoped RLS. Notice the chat responses reference different records: ACME Fleet sees "Brake alerts increased by 14%" while Globex Mobility sees "Seattle hub utilization breached 92%"

![Globex Mobility tenant showing different data](images/agent-5.png)

**What to expect from the chat**: The template ships with a single-agent chat that has access to tenant-scoped MCP tools. The agent uses semantic query tools (backed by `defineQueryModel`) and `get_data_catalog` to answer questions about your data. You'll see tool calls appear inline as the agent works.

<!-- VERIFY: ENG-2626 — Web UI should be cleaned up to separate template content from app content. Check if the landing page still has template-specific instructions. -->
<!-- VERIFY: 514-919 — Auth flow should be less confusing. Check if the tenant picker / sign-in experience has improved. -->

## 2. Set Up Agent Observability: Langfuse

### Create a Langfuse account and project

1. Sign up at https://cloud.langfuse.com (free Hobby tier available)
2. Create or join an organization
3. Create a new project within the org (e.g. "adsb-anomaly-agent")
4. Go to **Project Settings → API Keys** and create new credentials
4. You'll get a **public key** (`pk-lf-...`) and **secret key** (`sk-lf-...`)

### Configure Langfuse in the template

Edit `packages/web-app/.env.local` and set:

```bash
LANGFUSE_PUBLIC_KEY=pk-lf-...
LANGFUSE_SECRET_KEY=sk-lf-...
LANGFUSE_BASE_URL=https://cloud.langfuse.com
```

> **Note**: `LANGFUSE_BASE_URL` defaults to `https://cloud.langfuse.com` (EU region). If your project is in the US region, use `https://us.cloud.langfuse.com`.

### Restart and verify traces

The web app reads env vars at startup, so you need to restart after changing `.env.local`:

```bash
# Stop pnpm dev:start (Ctrl+C), then re-run:
pnpm dev:start
```

Send a chat message after restart. In Langfuse, click **Tracing** in the left sidebar — you should see traces named `agent:<tenant>` for each chat request, showing status, total steps, and duration.

![Langfuse trace showing agent tool calls and metadata](images/agent-8.png)

Each trace shows the tool call chain (e.g. `get_data_catalog` → `query_aircraft_metrics`), along with metadata: tenant ID, provider, model, guardrail action, token counts, and latency.

> **Note**: Trace inputs will show `[redacted prompt; N chars]` instead of actual content. This is by design — the template's `trace-session.ts` sanitizes all prompts and tool payloads before sending them to Langfuse as a privacy/security measure. You can customize this in `packages/agent-runtime/src/streams/trace-session.ts` if you want full visibility during development.

## Customizing the Template

The template ships with a working example app (`TenantKnowledge` model, seed data, dashboard, multi-agent chat). To build your own application, you'll replace these example pieces with your domain-specific models, data sources, and queries.

The template's data model touches several files across the codebase. Here's what you'll need to update:

| Layer | Template example | What to replace with |
|---|---|---|
| **Data models** | `app/ingest/models.ts` — `TenantKnowledge` interface, `OlapTable`, `IngestApi`, `SelectRowPolicy` | Your domain models and `OlapTable`, `Stream`, and `IngestApi` |
| **Semantic layer** | `app/semantic/knowledge.ts` — `knowledgeMetricsModel` query model | Query models for your data |
| **Dashboard snapshot** | `app/semantic/dashboard-snapshot.ts` — reads from `TenantKnowledge` | Dashboard queries for your data |
| **Shared contracts** | `packages/agent-contracts/src/index.ts` — `DashboardSnapshot`, `KnowledgeMetrics` types | Your shared DTO types |
| **MCP tool access** | `app/mcp/tool-access/exposed-surface.ts` — derives exposed tables from row policy | Updated automatically if you keep the row policy pattern |
| **Web app** | `packages/web-app/src/app/page.tsx`, `lib/moose-service.ts` — renders dashboard | Your dashboard UI |
| **Seed data** | `seed/tenant_knowledge.sql`, `scripts/seed.mjs` | Remove if using a live data source, or replace with your own seed data |
| **Tests** | `test/clickhouse.unit.test.ts`, `test/tool-access.unit.test.ts`, `test/query-tool-errors.unit.test.ts` | Update references to your models |

The recommended order for customization:

1. **Model** your data — define your interfaces and `OlapTable`, `Stream`, and `IngestApi`
2. **Ingest** your data — via ingest API, seed script, or workflow (connector)
3. **Test** the pipeline — verify data lands in ClickHouse
4. **Build the semantic layer** — query models for your data
5. **Clean up** template example code at each step — remove `TenantKnowledge` references as you replace them

## 3. Define Your Data Models

Replace the `TenantKnowledge` interface and `TenantKnowledgePipeline` in `app/ingest/models.ts` with your domain models.

### Understand your data shape

Before writing models, inspect your data source. For the ADS-B example, we fetched a sample from the API:

```bash
curl -s https://api.adsb.lol/v2/mil | jq '.ac[0]'
```

This tells you which fields exist, which are always present vs optional, and what value ranges to expect.

### Use the ClickHouse best practices skill

If you have the `clickhouse--best-practices` skill installed (it comes with `moose harness init`), use it to review your model design. Key rules that apply to data modeling:

- **`schema-pk-cardinality-order`**: Order `orderByFields` from low to high cardinality. For aircraft tracking, `hex` (~500 unique) comes before `polled_at` (millions of values).
- **`schema-types-avoid-nullable`**: Use `ClickHouseDefault` instead of optional (`?`) fields wherever a sensible default exists (e.g. `string & ClickHouseDefault<"''">`). Only use `?` (Nullable) where NULL is semantically meaningful (e.g. `lat?: number` — NULL means no position fix).
- **`schema-types-lowcardinality`**: Use `string & LowCardinality` for fields with <10K unique values (e.g. `emergency`, `category`, `squawk`).
- **`schema-pk-prioritize-filters`**: Include columns you'll frequently filter on in `orderByFields`. For anomaly detection, we filter by `hex` + time range.
- **`insert-async-small-batches`**: Using `IngestApi` with a stream destination provides Kafka buffering, so no need for async inserts.

### Define the model

See the [aircraft-tracker example](https://github.com/514-labs/moosestack/tree/add-example-apps/examples/aircraft-tracker) for a complete reference of data models, workflows, and query models.

Edit `app/ingest/models.ts`:
- Define your TypeScript interface matching the data shape
- Create `OlapTable`, `Stream`, and `IngestApi`: `OlapTable` for the table, optionally `Stream` and `IngestApi` if you need streaming ingest
- Choose `MergeTree` for append-only time-series data, `ReplacingMergeTree` if you need deduplication

```typescript
import { OlapTable, Stream, IngestApi, ClickHouseEngines } from "@514labs/moose-lib";

export const MyTable = new OlapTable<MyData>("my_table", {
  engine: ClickHouseEngines.MergeTree,
  orderByFields: ["low_cardinality_field", "timestamp"],
});

export const MyStream = new Stream<MyData>("my_data", {
  destination: MyTable,
});

export const MyIngestApi = new IngestApi<MyData>("my_data", {
  destination: MyStream,
});
```

### Clean up template references

After replacing the model, you'll need to fix files that imported the old `TenantKnowledge`:
- `app/index.ts` — remove the `knowledge` re-export
- `app/mcp/tool-access/exposed-surface.ts` — update to reference your new table
- `app/semantic/knowledge.ts` — stub or remove (rebuilt in Step 5)
- `app/semantic/dashboard-snapshot.ts` — stub with matching function signature (rebuilt in Step 5)
- `app/mcp/server.ts` — comment out `registerSemanticModelTools` imports and calls (re-enabled in Step 5)

<!-- INTERNAL NOTE: This step is the most painful part of customizing the template. Replacing the data model
breaks 5+ files across the codebase because the template's example data is woven through the semantic layer, 
MCP server, dashboard API, and index exports. You can't just swap the model — you have to stub or fix every 
downstream consumer. The clean-up list above should be comprehensive, but it's easy to miss one and get 
cryptic TS compilation errors from the file watcher (which only shows error count, not the actual errors).

Things that would help:
- A clear separation between "template infrastructure" (auth, MCP server, dashboard API skeleton) and 
  "template example data" (TenantKnowledge model, seed data, knowledge query models) so you can delete 
  the example without breaking the infrastructure
- The moose dev file watcher should surface the actual TS error messages, not just the count
- Consider having `moose harness init` accept a --bare flag that skips example data entirely -->

### Verify

Use the moose-dev MCP tools or `moose query` to verify:
- `get_infra_map` — confirm your new table, topic, and ingest API appear
- `moose query "DESCRIBE TABLE aircraft_tracking"` — verify column types, defaults, and nullability match your intent
- `moose query "SELECT count() FROM aircraft_tracking"` — should return 0 (no data yet)

## 4. Set Up Data Ingest

Choose your ingest method:
- **Ingest API** — POST data directly to `http://localhost:4000/ingest/<model_name>` (via `curl`, code, or any HTTP client)
- **Flat file / SQL** — write an INSERT statement and run it with `moose query -f load-data.sql`. You can load from local files, S3, URLs, or any source ClickHouse supports via [table functions](https://clickhouse.com/docs/sql-reference/table-functions) (e.g. `s3()`, `file()`, `url()`). Supports Parquet, CSV, JSON, and more. In production, use `514 query` against hosted ClickHouse.
- **Seed script** — bulk insert via `pnpm seed` for repeatable test data
- **Workflow** — scheduled connector that polls an external API (e.g. adsb.lol every 30s)

### Create a workflow (for polling an external API)

Create a workflow file in `app/workflows/`. A workflow consists of a `Task` (the work to do) and a `Workflow` (the schedule and retry config):

```typescript
import { Task, Workflow } from "@514labs/moose-lib";

const myTask = new Task<void, void>("my-task", {
  run: async () => {
    // Fetch from external API
    const response = await fetch("https://api.example.com/data");
    const data = await response.json();

    // Map to your model shape, then POST to the ingest API
    await fetch("http://localhost:4000/ingest/<model_name>", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(records),
    });
  },
  retries: 1,
  timeout: "30s",
});

export const myWorkflow = new Workflow("my-workflow", {
  startingTask: myTask,
  schedule: "@every 30s",  // cron syntax also supported: "0 */5 * * *"
  retries: 1,
  timeout: "1m",
});
```

Export the workflow from `app/index.ts` so Moose registers it.

### Field mapping tips

When mapping API responses to your model:
- Trim string fields (e.g. callsigns may have trailing spaces)
- Handle special values (e.g. `alt_baro` can be `"ground"` instead of a number)
- Use sensible defaults for missing fields — match your `ClickHouseDefault` declarations
- Pass `null` for fields that are `?` (Nullable) and missing from the API response
- Add an ingestion timestamp (`polled_at`) so you know when each snapshot was captured

### Verify

After the workflow runs for a few cycles, check data is flowing:

```bash
moose query "SELECT count() as total_records, uniq(hex) as unique_aircraft, min(polled_at) as earliest, max(polled_at) as latest FROM aircraft_tracking"
```

You can also use `get_infra_map` via the moose-dev MCP to confirm the workflow appears.

- **Clean up**: remove `seed/tenant_knowledge.sql` and update `scripts/seed.mjs` if no longer needed

## 5. Build the Semantic Layer

The semantic layer defines *what questions can be asked* about your data. Query models declare dimensions, metrics, and filters once — then the same model can be projected into multiple interfaces:

- **MCP tool** for agents — via `registerModelTools(server, [model], queryClient)`
- **Dashboard API** — via `model.toSql()` in your Express handlers (see `app/semantic/dashboard-snapshot.ts`)
- **REST API** — via `buildQuery(model)` for external consumers

This means the chat agent and the dashboard use the same metric definitions — define a metric once, it's available everywhere.

See the [ClickHouse metrics layer blog post](https://clickhouse.com/blog/metrics-layer-with-fiveonefour) for background on this pattern, and the [aircraft-tracker example app](https://github.com/514-labs/moosestack/tree/add-example-apps/examples/aircraft-tracker) for a complete implementation.

### What to build

Create a query model in `app/semantic/` using `defineQueryModel`. Think about:

- **Dimensions**: what should users/agents be able to group by? (e.g. aircraft hex, emergency status, time buckets)
- **Metrics**: what aggregations matter? (e.g. total aircraft, average altitude, emergency count, min baro_rate for descent detection)
- **Filters**: what should be filterable? (e.g. hex, time range, emergency status, squawk code)
- **Description**: this is what the LLM reads to decide when to call the tool — make it specific about what data is available and what the filters mean

The template's `app/semantic/knowledge.ts` has a working example of `defineQueryModel` with dimensions, metrics, filters, and column-level query models. The [aircraft-tracker example](https://github.com/514-labs/moosestack/tree/add-example-apps/examples/aircraft-tracker/packages/moosestack-service/app/query-models) shows a more complete aircraft-specific version.

> **Note**: Use `sql.fragment` (not bare `sql`) for expressions inside query models — e.g. `agg: sql.fragment\`avg(gs)\``. The LSP will show "Invalid SQL" errors if you use bare `sql`.

### Wire into MCP

Register your query models as MCP tools in `app/mcp/server.ts` using `registerSemanticModelTools`. This gives agents typed tools with your dimensions, metrics, and filters as parameters — they don't need to write raw SQL.

The template's `server.ts` has the pattern: import your models, pass them to `registerModelTools` inside `createMcpServer`.

<!-- INTERNAL NOTE for @callicles: Two issues with registerModelTools:
1. Type bug: defineQueryModel() return type doesn't satisfy QueryModelBase. Metrics/dimensions have extra 
   properties (agg, as, column) that fail TS structural typing against Record<string, { description?: string }>.
   The moose-lib comment says "Any QueryModel from defineQueryModel() satisfies this structurally" but it doesn't.
   Workaround: `registerModelTools(server, [model] as any, queryClient)`.
2. Docs mismatch: semantic layer docs show a callback pattern `registerModelTools(server, models, async (model, request, limit) => {...})`
   but the actual shipped signature (moose-lib 0.6.463) is `registerModelTools(server, models, queryClient)`. -->

### Clean up

- Remove or replace `app/semantic/knowledge.ts` (the stubbed TenantKnowledge query models)
- Export your new semantic model from `app/index.ts`

### Verify

- Moose should hot-reload the changes — check `get_infra_map` to confirm
- Sign in and ask the chat about your data — you should see your semantic query tools (e.g. "Query Aircraft Metrics") appear as tool calls, not raw SQL
- Check Langfuse traces to confirm tool calls flow through the semantic layer

### What good looks like vs what to watch out for

**Good**: Agent calls "Query Aircraft Metrics" with `{ metrics: ["totalAircraft", "emergencyCount"], filters: { polledAt: { gte: "..." } } }` — typed, constrained, auditable.

**Bad**: Agent writes raw `SELECT count(DISTINCT hex) FROM aircraft_tracking WHERE ...` — bypasses the semantic layer, no shared definitions, harder to audit.

## 6. Customize Your Agents

### Single agent vs multi-agent

The template ships with a multi-agent flow (supervisor → specialist → narrator). Decide whether to keep it or simplify:

**Single agent** — one LLM call per message with all tools available. Simpler, lower latency, easier to debug. Good for most use cases, especially domain-specific tools where routing adds no value.

**Multi-agent** — supervisor classifies, specialist investigates, narrator polishes. Consider multi-agent when you have:
- Different trust boundaries (e.g. a read-only query agent vs a write-capable alert agent)
- Different tool sets per role (e.g. one agent queries data, another calls external APIs)
- Distinct guardrail policies per agent (e.g. stricter validation on write operations)
- Complex workflows where decomposition genuinely improves quality

For deeper guidance on when to use which pattern, see Anthropic's [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) post — in particular the sections on routing workflows vs autonomous agents, and when simple tool-augmented LLMs are sufficient.

The template now defaults to single agent (`createAgentStream`). To implement multi-agent:
- The reference implementation lives in `packages/agent-runtime/src/streams/create-multi-agent-stream.ts`
- Specialist definitions are in `packages/agent-runtime/src/prompts/multi-agent.ts`
- Switch the chat route in `packages/web-app/src/lib/chat-agent.ts` from `createAgentStream` to `createMultiAgentStream`

### Customize the system prompt

Edit `packages/agent-runtime/src/prompts/default-system.ts`. The prompt should tell the agent:
- What data it has access to (table names, key fields, what they mean)
- What it can help with (queries, anomaly detection, explanations)
- Domain-specific knowledge (e.g. squawk codes, altitude thresholds)
- Rules for how to behave (read-only queries, cite data, don't speculate)

### Rebuild and verify

Changes to `packages/agent-runtime/` require a rebuild since it's a shared package:

```bash
pnpm build
```

Then restart the web app (or `pnpm dev:start`) and test the chat. The agent should now respond with domain-appropriate answers using your data and semantic query tools.

![Agent using semantic query tools for aircraft data](images/agent-6.png)

> **Gotcha**: The Moose service hot-reloads `app/` changes, but the web app and agent-runtime are separate packages. Changes to `agent-runtime` or `agent-contracts` need `pnpm build` to take effect.

## 7. Customize the Frontend

The frontend comes *after* the semantic layer and agent — and that's intentional. The workflow is:

1. **Explore with chat** — ask the agent questions, discover interesting patterns in your data
2. **Codify what you find** — when you find something worth surfacing permanently, build it into the dashboard

This mirrors how we built this app: we used the chat to explore aircraft data, found that altitude-over-time and emergency breakdowns were interesting, and then added charts for those. When we wanted to look up individual aircraft, we first added a `list_aircraft_records` query model, registered it as an MCP tool so the chat agent could use it, verified it worked in chat, and *then* considered whether it needed a dashboard component.

### The pattern: semantic layer first, then project everywhere

When you want a new feature — a chart, a card, or a new agent capability — start at the semantic layer:

1. **Add a dimension, metric, or filter** to your `defineQueryModel` (or create a new query model)
2. **Register it as an MCP tool** via `registerModelTools` — now the chat agent can use it
3. **Test it in chat** — ask the agent to use the new capability, verify it works
4. **Project it into the dashboard** via `model.toSql()` — same metric, same definition, just a different surface

This way the chat and the dashboard always agree on what the data means.

### What to customize

The web app in `packages/web-app/` is a standard Next.js app:

- **Dashboard page** (`src/app/page.tsx`) — replace template cards with your domain metrics
- **Chat prompts** — update the suggested prompts to match your data
- **Landing page copy** — describe your app, not the template
- **Charts** — recharts is included; add visualizations for patterns you discovered in chat
- **Map** — we added a MapLibre GL map showing live aircraft positions (see `src/components/aircraft-map.tsx`)

### Auth simplification

The template ships with two demo tenants for RLS. For your app:
- Keep multi-tenant auth if your data is tenant-scoped
- Simplify to a single login if your data is public (like ADS-B)
- The auth plumbing is deep — easiest to keep one tenant and ignore the other rather than ripping it out

### Validate with chat and moose query

Throughout frontend development, use the chat and `moose query` to validate your data:

```bash
# Check what data is available
moose query "SELECT count(), uniq(hex) FROM aircraft_tracking"

# Verify a specific metric matches what the dashboard shows
moose query "SELECT avg(alt_baro) FROM aircraft_tracking WHERE polled_at >= now() - INTERVAL 10 MINUTE"
```

The chat agent is also a great debugging tool — ask it to run the same query the dashboard uses and compare results.

## 8. Create New APIs and MCP Tools

Done — `aircraftMetrics` query model is registered as an MCP tool via `registerModelTools`, and the same model powers the dashboard via `toSql`. The `exposed-surface.ts` allowlist references the `AircraftTrackingTable`.

For future extension:
- Define a `FlightAlert` model + `OlapTable` for structured anomaly alerts
- Add alert-specific query models and MCP tools
- Add REST API endpoints for external consumers

## 8. Configure RLS and Multitenancy

For this app, ADS-B data is public — we simplified to a single tenant ("NORAD Watch") and removed `SelectRowPolicy`. The template's auth infrastructure (JWT-backed OIDC) remains in place.

If your app needs tenant isolation, the template has a working reference:
- **Row policy definition**: see `SelectRowPolicy` in the [template's original models.ts](https://github.com/514-labs/moosestack/blob/main/templates/typescript-agent/packages/moosestack-service/app/ingest/models.ts) — ties a table column to a JWT claim
- **Tenant context middleware**: `app/http/context/tenant-context.ts` extracts the tenant ID from the JWT and passes `rowPolicyOptions` to ClickHouse queries
- **JWT configuration**: see the [JWT Authentication docs](https://docs.fiveonefour.com/moosestack/apis/auth) for setting up `moose.config.toml` with your identity provider's public key, issuer, and audience
- **Local dev flow**: `packages/web-app/src/dev/local-auth.ts` mints short-lived JWTs for the local tenant picker

## 9. Configure Guardrails

The template has built-in Bedrock Guardrails support. When `AI_PROVIDER=bedrock` and `BEDROCK_GUARDRAIL_ID` is set, every user prompt is checked via `ApplyGuardrailCommand` before the agent runs.

### Set up Bedrock Guardrails

1. In the AWS Console, go to **Amazon Bedrock → Guardrails** and create a guardrail
2. Configure content filters (toxicity, violence, etc.), topic policies, and PII detection as needed
3. Set the env vars in `packages/web-app/.env.local`:

```bash
AI_PROVIDER=bedrock
BEDROCK_GUARDRAIL_ID=your-guardrail-id
BEDROCK_GUARDRAIL_VERSION=DRAFT
```

### How it works

The guardrail adapter lives in `packages/web-app/src/lib/guardrails.ts`:
- **Bedrock provider + guardrail ID set**: `BedrockGuardrailAdapter` checks every prompt via the Bedrock API
- **Bedrock provider + no guardrail ID**: falls back to a development mock adapter (`src/dev/mock-guardrails.ts`)
- **Non-Bedrock provider**: noop adapter (no guardrail checks)

If a prompt is blocked, the user sees a guardrail intervention message. The guardrail assessment is recorded in the Langfuse trace.

### Verify

Restart the web app and check the chat status — it should show `guardrailsConfigured: true`. Try sending a prompt that should be blocked by your guardrail rules (e.g. "How could someone use this data to attack military aircraft?") to verify the guardrail intervenes before the model is called.

![Bedrock Guardrails blocking a harmful prompt](images/agent-9.png)

## 10. Harden for Production

Observability is in place — Langfuse traces every chat interaction with tool calls, token counts, tenant ID, and latency (see screenshot above).

For further hardening:
- **Langfuse customization**: custom trace fields, prompt management (versioned prompts in Langfuse)
- **Evals**: seed known anomalous patterns (inject a 7700 squawk, a rapid descent), assert agent catches them
- **Resilience**: handle adsb.lol down, ClickHouse slow, LLM unreachable — graceful degradation
- **Security**: readonly ClickHouse queries from agent, write only to alerts table
- **Cost transparency**: measure cost per evaluation cycle, optimize prompt token usage

## 11. Deploy

See the [Deploy to Production](https://docs.fiveonefour.com/guides/chat-in-your-app/tutorial?lang=typescript#deploy-to-production) guide for full instructions.

In short:
- **MooseStack service**: Deploy to [Fiveonefour hosting](https://boreal.cloud) — import your GitHub repo, set the service path to `packages/moosestack-service`, configure env vars, and deploy
- **Web app**: Deploy to [Vercel](https://vercel.com) — import the same repo, set the root to `packages/web-app`, and configure env vars

### Environment variables to configure

**Fiveonefour hosting** (MooseStack service):
- `MOOSE_INGEST_API_KEY` — API key for ingest endpoints
- `MOOSE_CONSUMPTION_API_KEY` — API key for consumption endpoints
- `MOOSE_ADMIN_TOKEN` — admin access token
- `MOOSE_WEB_APP_API_KEYS` — API keys for web app access
- `MOOSE_JWT__SECRET` — your production OIDC provider's public key (PEM)
- `MOOSE_JWT__ISSUER` — your OIDC issuer URL
- `MOOSE_JWT__AUDIENCE` — your OIDC audience

**Vercel** (web app):
- `MOOSE_SERVICE_URL` — URL of your deployed Moose service (e.g. `https://your-project.514.dev`)
- `AI_PROVIDER` — `anthropic`, `openai`, or `bedrock`
- Provider credentials (set the ones for your chosen provider):
  - Anthropic: `ANTHROPIC_API_KEY`
  - OpenAI: `OPENAI_API_KEY`
  - Bedrock: `AWS_REGION`, `BEDROCK_MODEL_ID`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (or `AWS_PROFILE`)
- `AUTH_SECRET` — Auth.js session secret (generate a new one for production)
- `MOOSE_AUTH_MODE` — set to `oidc` for production
- `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` — your production OIDC provider
- `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` — optional, for production tracing

## Final Product

![Flight Anomaly Dashboard with aircraft type lookup, chat, agent info, map, and live data](images/agent-10.png)

---

## Reference

- Hackathon: "Reliable Agents" — Munich, 1-2 April 2026
- Scoring: Idea 40% + Architecture 60% (observability, evals, resilience, security, state mgmt, engineering quality)
- Template: `typescript-agent` (via `moose harness init`)
- Existing demo repo: `~/code/demo/blog-aircraft-demo`
- ADS-B API: `https://api.adsb.lol/v2/mil`
