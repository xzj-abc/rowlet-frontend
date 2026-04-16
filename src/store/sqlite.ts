import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { RunEvent } from "../event-bus/bus.js";

type BetterSqliteDatabase = {
  exec(sql: string): void;
  prepare(sql: string): {
    run(params?: Record<string, unknown>): void;
  };
  close(): void;
};

type BetterSqliteCtor = new (path: string) => BetterSqliteDatabase;

export type RunRecord = {
  id: string;
  projectRoot: string;
  status: "running" | "success" | "failed" | "aborted";
  maxIterations: number;
  startedAt: string;
  endedAt?: string;
};

export class RunStore {
  private readonly db: BetterSqliteDatabase;

  private constructor(db: BetterSqliteDatabase) {
    this.db = db;
  }

  static async open(projectRoot: string): Promise<RunStore> {
    const dbPath = join(projectRoot, ".autotest", "run-store.db");
    await mkdir(dirname(dbPath), { recursive: true });
    const mod = (await import("better-sqlite3")) as unknown as { default: BetterSqliteCtor };
    const Database = mod.default;
    const db = new Database(dbPath);
    const store = new RunStore(db);
    store.migrate();
    return store;
  }

  private migrate(): void {
    this.db.exec(`
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS runs (
        id TEXT PRIMARY KEY,
        project_root TEXT NOT NULL,
        status TEXT NOT NULL,
        started_at TEXT NOT NULL,
        ended_at TEXT,
        max_iterations INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS iterations (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        idx INTEGER NOT NULL,
        status TEXT NOT NULL,
        error_fingerprint TEXT,
        duration_ms INTEGER,
        FOREIGN KEY (run_id) REFERENCES runs(id)
      );

      CREATE TABLE IF NOT EXISTS steps (
        id TEXT PRIMARY KEY,
        iteration_id TEXT NOT NULL,
        name TEXT NOT NULL,
        status TEXT NOT NULL,
        started_at TEXT NOT NULL,
        ended_at TEXT,
        FOREIGN KEY (iteration_id) REFERENCES iterations(id)
      );

      CREATE TABLE IF NOT EXISTS llm_calls (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        iteration_id TEXT,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        usage_json TEXT NOT NULL,
        cost REAL NOT NULL,
        latency_ms INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (run_id) REFERENCES runs(id),
        FOREIGN KEY (iteration_id) REFERENCES iterations(id)
      );

      CREATE TABLE IF NOT EXISTS artifacts (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        iteration_id TEXT,
        type TEXT NOT NULL,
        path TEXT NOT NULL,
        meta_json TEXT,
        FOREIGN KEY (run_id) REFERENCES runs(id),
        FOREIGN KEY (iteration_id) REFERENCES iterations(id)
      );

      CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        event_type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (run_id) REFERENCES runs(id),
        UNIQUE (run_id, seq)
      );

      CREATE UNIQUE INDEX IF NOT EXISTS ux_iterations_run_idx ON iterations(run_id, idx);
      CREATE INDEX IF NOT EXISTS ix_runs_status_started ON runs(status, started_at);
      CREATE INDEX IF NOT EXISTS ix_iterations_run_idx ON iterations(run_id, idx);
      CREATE INDEX IF NOT EXISTS ix_steps_iteration_started ON steps(iteration_id, started_at);
      CREATE INDEX IF NOT EXISTS ix_llm_calls_run_iteration ON llm_calls(run_id, iteration_id);
      CREATE INDEX IF NOT EXISTS ix_events_run_seq_created ON events(run_id, seq, created_at);
      CREATE INDEX IF NOT EXISTS ix_artifacts_run_iteration_type ON artifacts(run_id, iteration_id, type);
    `);
  }

  insertRun(run: RunRecord): void {
    this.db
      .prepare(
        `INSERT INTO runs (id, project_root, status, started_at, ended_at, max_iterations)
         VALUES (@id, @projectRoot, @status, @startedAt, @endedAt, @maxIterations)`
      )
      .run({
        id: run.id,
        projectRoot: run.projectRoot,
        status: run.status,
        startedAt: run.startedAt,
        endedAt: run.endedAt ?? null,
        maxIterations: run.maxIterations
      });
  }

  updateRunStatus(runId: string, status: RunRecord["status"], endedAt?: string): void {
    this.db
      .prepare(`UPDATE runs SET status = @status, ended_at = @endedAt WHERE id = @runId`)
      .run({ status, endedAt: endedAt ?? null, runId });
  }

  appendEvent(event: RunEvent): void {
    this.db
      .prepare(
        `INSERT INTO events (id, run_id, seq, event_type, payload_json, created_at)
         VALUES (@id, @runId, @seq, @eventType, @payloadJson, @createdAt)`
      )
      .run({
        id: `${event.runId}:${event.seq}`,
        runId: event.runId,
        seq: event.seq,
        eventType: event.type,
        payloadJson: JSON.stringify(event.payload),
        createdAt: event.createdAt
      });
  }

  appendLlmCall(input: {
    id: string;
    runId: string;
    iterationId?: string;
    provider: string;
    model: string;
    usageJson: string;
    cost: number;
    latencyMs: number;
    createdAt: string;
  }): void {
    this.db
      .prepare(
        `INSERT INTO llm_calls (id, run_id, iteration_id, provider, model, usage_json, cost, latency_ms, created_at)
         VALUES (@id, @runId, @iterationId, @provider, @model, @usageJson, @cost, @latencyMs, @createdAt)`
      )
      .run({
        id: input.id,
        runId: input.runId,
        iterationId: input.iterationId ?? null,
        provider: input.provider,
        model: input.model,
        usageJson: input.usageJson,
        cost: input.cost,
        latencyMs: input.latencyMs,
        createdAt: input.createdAt
      });
  }

  close(): void {
    this.db.close();
  }
}

