# autotest-cli

AI-driven frontend test runner with auto-fix loop (Playwright-style workflow), local dashboard, and run reports.

## Table of Contents

- [Installation](#installation)
- [Quick Start](#quick-start)
- [How It Works](#how-it-works)
- [Configuration](#configuration)
- [Test Case File](#test-case-file)
- [CLI Commands](#cli-commands)
- [Output & Reports](#output--reports)
- [Safety Controls](#safety-controls)
- [Troubleshooting](#troubleshooting)

## Installation

```bash
npm i -D autotest-cli
```

Or run without install:

```bash
npx autotest-cli run --ui
```

## Quick Start

1. Initialize config in your frontend project root:

```bash
npx autotest-cli init
```

2. Edit `.autotest.yml` (project config).
3. Add test case file (YAML or JSON), default path: `.autotest/cases/smoke.yaml`.
4. Run:

```bash
npx autotest-cli run --ui --ui-port 4310
```

## How It Works

1. Load config (`project > global > defaults`).
2. Start app server and wait for health check.
3. Run test command.
4. If failed, call LLM to propose patch, apply patch, run gates, retry.
5. Stop on success, max iteration, or repeated error fingerprint.
6. Persist report/events/artifacts in project.

## Configuration

Config files:

- Project: `./.autotest.yml`
- Global: `~/.autotest/config.yml`

Priority:

`project config > global config > defaults`

Run rule:

- Must execute in target project root.

Example `.autotest.yml`:

```yaml
projectRoot: .
startCommand: npm run dev
healthCheckUrl: http://127.0.0.1:5173/health
testCommand: npm run test:e2e
maxIterations: 5

llm:
  defaultProvider: openai
  defaultModel: gpt-5.4-mini
  providers:
    openai:
      apiKeyEnv: OPENAI_API_KEY
      baseURL: https://api.openai.com/v1
  routing:
    debug: openai:gpt-5.4-mini
    patch: openai:gpt-5.4
    review: openai:gpt-5.4-mini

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

## Test Case File

Supported formats:

- `yaml`: object with `cases` array
- `json`: array

YAML example:

```yaml
cases:
  - id: login-smoke
    title: login page loads
    steps:
      - action: goto
        url: /login
```

## CLI Commands

```bash
autotest init
autotest doctor
autotest run [--ui] [--ui-port 4310]
```

- `init`: create `.autotest.yml` template and sample case file.
- `doctor`: validate environment and resolved config.
- `run`: execute full loop.
- With `--ui`, dashboard starts on local port and browser auto-open is attempted.

## Output & Reports

Generated in your project:

- `.autotest/reports/<runId>/summary.json`
- `.autotest/reports/<runId>/summary.md`
- `.autotest/run-store.db`
- `.autotest/artifacts/<runId>/...`

## Safety Controls

- Patch path allowlist / blocklist
- Max iteration cap
- Repeated error fingerprint stop
- Per-project run lock (`.autotest/run.lock`)
- Recovery checkpoint (`.autotest/recovery.json`)
- Gate command allowlist (`lint`, `typecheck`, `test`) with dangerous pattern rejection

## Troubleshooting

- Health check timeout:
  - Verify `startCommand` and `healthCheckUrl`.
  - Prefer `127.0.0.1` if `localhost` resolution is unstable.
- Gate failed:
  - Ensure `package.json` has `lint`, `typecheck`, `test` scripts.
- UI not opening automatically:
  - Tool already continues running; open printed URL manually.
