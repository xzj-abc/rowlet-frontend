# Frontend AutoTest CLI Technical Plan

## 1. Goal and Scope

Build a TypeScript CLI tool that can:

1. Run in current project root and read test cases.
2. Start the project automatically based on project config.
3. Run Playwright tests with AI-driven analysis and fixing.
4. Retry with a maximum iteration limit.
5. Persist execution records in the project.
6. Provide a local UI dashboard during execution (task status + token usage).
7. Support multiple LLM providers via config files.

Out of scope for initial MVP:

- Full autonomous broad refactoring across the whole repo.
- Production deployment orchestration.
- Cloud multi-tenant job scheduling.
- Cross-project execution by passing external project path.

## 2. High-Level Architecture

Core components:

1. `cli`: command entrypoint and user interaction.
2. `config-loader`: load and merge configuration.
3. `project-adapter`: detect/start frontend app and health checks.
4. `orchestrator`: task state machine and iteration loop.
5. `test-engine`: Playwright execution and artifact collection.
6. `ai-fixer`: failure analysis + patch generation/apply.
7. `validator`: lint/typecheck/test gate after each patch.
8. `provider-registry`: multi-LLM abstraction and routing.
9. `event-bus`: real-time structured events.
10. `ui-server`: local dashboard over websocket/SSE.
11. `reporter`: write JSON/Markdown reports into project.
12. `run-store`: persist run/iteration/events/usage (SQLite preferred).

## 3. Configuration Strategy

Priority rule:

`project config > global config > defaults`

No CLI config override layer.

Files:

- Global: `~/.autotest/config.yml`
- Project: `<projectRoot>/.autotest.yml`

Execution rule:

- CLI must be executed in the target project root.
- External project path input is not supported.

Credential rule:

- API keys come from environment variables.
- Config files store provider/model/baseURL/routing metadata.

Example global config:

```yaml
llm:
  defaultProvider: openai
  defaultModel: gpt-5.4-mini
  providers:
    openai:
      apiKeyEnv: OPENAI_API_KEY
      baseURL: https://api.openai.com/v1
    anthropic:
      apiKeyEnv: ANTHROPIC_API_KEY
    gemini:
      apiKeyEnv: GEMINI_API_KEY
```

Example project config:

```yaml
projectRoot: .
startCommand: npm run dev
healthCheckUrl: http://localhost:5173
testCommand: npx playwright test
maxIterations: 5
llm:
  defaultProvider: anthropic
  defaultModel: claude-sonnet-4
  routing:
    debug: openai:gpt-5.4-mini
    patch: anthropic:claude-sonnet-4
patch:
  allowedPaths:
    - src/**
    - tests/**
  blockedPaths:
    - .env*
    - package-lock.json
    - pnpm-lock.yaml
validation:
  runLint: true
  runTypecheck: true
report:
  dir: .autotest/reports
testCases:
  format: yaml
  path: .autotest/cases/smoke.yaml
```

Test case input:

- Supported formats: `yaml` and `json`.
- Case files must be project-local paths.
- Recommended locations:
  - `.autotest/cases/*.yaml`
  - `.autotest/cases/*.json`

## 4. CLI Commands

Proposed commands:

1. `autotest init`  
   Generate project config template.
2. `autotest run [--ui] [--ui-port 4310]`  
   Execute full autonomous loop.
3. `autotest ui --run-id <id>`  
   Open/read historical run from persisted store.
4. `autotest report --run-id <id> [--json]`  
   Render summary report.
5. `autotest doctor`  
   Validate environment, Playwright dependency, provider configs.

Input behavior:

- `autotest run` always uses current working directory as project root.
- Missing or invalid case files cause fail-fast with explicit errors.

## 5. End-to-End Execution Flow

1. Load config (`defaults -> global -> project`) and validate with `zod`.
2. Resolve provider/model routing and validate required env keys exist.
3. Initialize run record and event channel.
4. Start project server with adapter and wait for health check.
5. Run Playwright tests and capture artifacts.
6. If all pass, finalize success.
7. If failures exist:
   - Build structured failure context.
   - Call selected LLM provider for diagnosis and patch proposal.
   - Apply patch under path guard.
   - Run validator gates (`lint/typecheck/targeted tests`).
   - Re-run failed tests.
8. Stop when:
   - Success, or
   - max iterations reached, or
   - repeated error fingerprint threshold reached.
9. Persist final report and artifacts index.

### 5.1 Concurrency and Mutual Exclusion

- Only one active run per project root by default.
- Use lock file `.autotest/run.lock` with `pid`, `runId`, `startedAt`.
- Acquire lock atomically; if lock exists:
  - process alive -> reject new run.
  - process dead -> treat as stale lock, recover, then continue.
- Keep DB/event writes single-writer under lock.

### 5.2 Crash Recovery

- Persist durable checkpoints at phase boundaries:
  - `server_started`
  - `tests_finished`
  - `patch_applied`
  - `validation_finished`
- On abnormal exit:
  - mark run `aborted`
  - terminate orphan dev server via persisted PID/port
  - preserve partial artifacts and event log
  - clear stale lock after cleanup
- Optional later mode: resume from last durable checkpoint.

## 6. Multi-LLM Provider Design

### 6.1 Provider Abstraction

Common interface (TypeScript concept):

```ts
type LlmUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimated: boolean;
};

type LlmResponse = {
  content: string;
  toolCalls?: Array<{ name: string; arguments: string }>;
  finishReason?: string;
  usage: LlmUsage;
  latencyMs: number;
  requestId?: string;
};

interface LlmProvider {
  name: string;
  chat(input: ChatInput): Promise<LlmResponse>;
}
```

### 6.2 Routing

- Default provider/model from merged config.
- Task-level routing by phase (`debug`, `patch`, `review`).
- Optional fallback chain on provider failure.
- Every switch must be logged in run report.

### 6.3 Usage and Cost

- Prefer usage from provider API response.
- If unavailable, estimate and mark `estimated = true`.
- Maintain per-model pricing table version for reproducible cost reports.

## 7. Multi-Agent Orchestration (Planned)

Target pattern: `Supervisor + Specialists`

- `Supervisor`: global state machine and stop conditions.
- `Test-Agent`: execute/re-run tests and collect failures.
- `Debug-Agent`: root cause analysis.
- `Patch-Agent`: generate minimal safe patch.
- `Review-Agent`: risk checks and policy compliance.

Communication contract:

- Structured JSON context only (avoid unconstrained free-form exchange).
- Each step emits typed event and status.
- Gate checks are mandatory before next iteration.

Recommended implementation path:

1. MVP: single-agent orchestrator + multi-provider support.
2. V1.5: introduce specialist agents behind same orchestrator contracts.

## 8. UI Dashboard During Run

Launch behavior:

- `autotest run --ui` starts local UI server, default `http://localhost:4310`.
- CLI remains source of truth; UI subscribes to stream.

UI minimum pages:

1. Run overview: current stage, elapsed time, iteration, status.
2. Iteration timeline: pass/fail per round with error summary.
3. Token panel: per-step and cumulative token/cost.
4. Artifacts panel: logs, screenshots, traces, patch diffs.

Transport and reliability:

- WebSocket or SSE for real-time events.
- On reconnect, client fetches persisted history and resumes stream.
- Multi-run sessions isolated by `runId`.

## 9. Data Model and Persistence

Use SQLite in project path: `.autotest/run-store.db`.

Suggested tables:

1. `runs`
   - `id`, `project_root`, `status`, `started_at`, `ended_at`, `max_iterations`
2. `iterations`
   - `id`, `run_id`, `index`, `status`, `error_fingerprint`, `duration_ms`
3. `steps`
   - `id`, `iteration_id`, `name`, `status`, `started_at`, `ended_at`
4. `llm_calls`
   - `id`, `run_id`, `iteration_id`, `provider`, `model`, `usage_json`, `cost`, `latency_ms`
5. `artifacts`
   - `id`, `run_id`, `iteration_id`, `type`, `path`, `meta_json`
6. `events`
   - `id`, `run_id`, `seq`, `event_type`, `payload_json`, `created_at`

Index and constraint recommendations:

- Foreign keys:
  - `iterations.run_id -> runs.id`
  - `steps.iteration_id -> iterations.id`
  - `llm_calls.run_id -> runs.id`
  - `llm_calls.iteration_id -> iterations.id`
  - `artifacts.run_id -> runs.id`
  - `artifacts.iteration_id -> iterations.id`
  - `events.run_id -> runs.id`
- Unique constraints:
  - `events(run_id, seq)`
  - `iterations(run_id, index)`
- Indexes:
  - `runs(status, started_at)`
  - `iterations(run_id, index)`
  - `steps(iteration_id, started_at)`
  - `llm_calls(run_id, iteration_id)`
  - `events(run_id, seq, created_at)`
  - `artifacts(run_id, iteration_id, type)`
- Transaction rule:
  - each step transition and event append should be in one DB transaction.

Report outputs:

- `.autotest/reports/<runId>/summary.json`
- `.autotest/reports/<runId>/summary.md`
- `.autotest/reports/<runId>/artifacts/*`

## 10. Safety and Quality Gates

Required controls:

1. Patch path whitelist and critical file blocklist.
2. Max iteration hard cap.
3. Error fingerprint repetition stop.
4. Git checkpoint before each patch (or worktree isolation).
5. Mandatory validation gates after patch.
6. Flaky guard: confirm reproducibility before patching.
7. Optional manual approval mode for high-risk repos.

### 10.1 Gate Command Security Boundary

- Gate execution uses allowlisted logical commands only: `lint`, `typecheck`, `test`.
- Resolve gates to `package.json` scripts (for example `npm run lint`), not arbitrary shell input.
- Reject dangerous patterns in gate script values:
  - separators/chaining: `;`, `&&`, `||`, `|`
  - subshell/substitution: `$()`, backticks
  - destructive commands: `rm -rf`, `git reset --hard`
- Enforce per-gate timeout and fail-fast on non-zero exit.
- Persist gate command, exit code, and duration in report.

## 11. Recommended Project Structure

```text
autotest/
  src/
    cli/
    config/
    orchestrator/
    adapter/
    test-engine/
    ai/
      providers/
      routing/
    validator/
    reporter/
    event-bus/
    ui/
    store/
    types/
  templates/
    autotest.yml
  docs/
  package.json
```

## 12. MVP Milestones

### Milestone 1 (Core Loop)

- Config loader (global + project + defaults)
- One LLM provider
- Playwright run + artifact collection
- Patch apply + validation + retry
- JSON/MD report

### Milestone 2 (UI + Usage)

- Event bus and local UI server
- Real-time run status
- Token usage and cost panel
- SQLite run store

### Milestone 3 (Multi-Provider + Routing)

- Provider registry
- Routing policy per phase
- Fallback and switch logging

### Milestone 4 (Multi-Agent)

- Supervisor + specialist contracts
- Agent state transition integration
- Advanced stop strategy and risk review

## 13. Risks and Mitigations

1. Non-deterministic AI patches  
   Mitigation: strict gates + minimal diff prompt + rollback checkpoint.
2. Flaky E2E tests  
   Mitigation: reproducibility check + retry policy + flaky tagging.
3. Provider API schema differences  
   Mitigation: strict provider adapter contracts and normalization.
4. Cost blow-up on long loops  
   Mitigation: token budgets, iteration caps, cheaper debug model route.
5. Repo safety concerns  
   Mitigation: path restrictions, critical file blocklist, optional human approval.

## 14. Implementation Notes

- Node.js 20+.
- TypeScript strict mode recommended.
- Libraries:
  - CLI: `commander`
  - Validation: `zod`
  - Process execution: `execa`
  - Logging: `pino`
  - DB: `better-sqlite3` (or Prisma + SQLite if ORM needed)
  - Testing: `@playwright/test`, `vitest`
