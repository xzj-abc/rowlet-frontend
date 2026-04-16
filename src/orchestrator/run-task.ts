import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { runAiFix } from "../ai/fixer.js";
import { getProvider, resolveRoute } from "../ai/router.js";
import { createProviderRegistry } from "../ai/registry.js";
import { EventBus } from "../event-bus/bus.js";
import { writeRunSummary } from "../reporter/reporter.js";
import type { ResolvedConfig } from "../config/schema.js";
import { startProjectServer } from "../test-engine/project-adapter.js";
import { runPlaywrightCommand } from "../test-engine/runner.js";
import { RunLockManager } from "./lock.js";
import { RecoveryManager } from "./recovery.js";
import { runGates } from "../validator/gates.js";
import { RunStore } from "../store/sqlite.js";
import type { TestCase } from "../test-engine/types.js";

type RunTaskOptions = {
  projectRoot: string;
  config: ResolvedConfig;
  testCases: TestCase[];
  uiEnabled: boolean;
  uiPort: number;
  eventBus?: EventBus;
  onEvent?: (event: { type: string; payload: Record<string, unknown> }) => void;
};

function createRunId(): string {
  const t = new Date().toISOString().replace(/[:.]/g, "-");
  return `run-${t}`;
}

function fingerprintFailure(summary?: string): string {
  return (summary ?? "unknown_failure").slice(0, 200);
}

export async function runTask(options: RunTaskOptions): Promise<void> {
  const { projectRoot, config } = options;
  const runId = createRunId();
  const startedAt = new Date().toISOString();
  const eventBus = options.eventBus ?? new EventBus();
  const lock = new RunLockManager(projectRoot);
  const recovery = new RecoveryManager(projectRoot);
  const registry = createProviderRegistry(config);
  const patchRoute = resolveRoute(config, "patch");
  const patchProvider = getProvider(registry, patchRoute.provider);
  const reportRoot = join(projectRoot, config.report.dir);
  const artifactsDir = join(projectRoot, ".autotest", "artifacts", runId);
  await mkdir(artifactsDir, { recursive: true });

  const store = await RunStore.open(projectRoot);
  const emit = (type: string, payload: Record<string, unknown>): void => {
    const event = eventBus.emit(runId, type, payload);
    options.onEvent?.({ type, payload });
    if (runInserted) {
      store.appendEvent(event);
    }
  };

  let tokenTotal = 0;
  let completedIterations = 0;
  let status: "success" | "failed" | "aborted" = "failed";
  const notes: string[] = [];
  let lockAcquired = false;
  let runInserted = false;

  let serverStop: (() => Promise<void>) | null = null;
  try {
    await lock.acquire({ pid: process.pid, runId, startedAt });
    lockAcquired = true;
    await store.insertRun({
      id: runId,
      projectRoot,
      status: "running",
      maxIterations: config.maxIterations,
      startedAt
    });
    runInserted = true;
    emit("TASK_STARTED", { runId, maxIterations: config.maxIterations, ui: options.uiEnabled, uiPort: options.uiPort });

    const stale = await recovery.read();
    if (stale?.serverPid) {
      await recovery.cleanupOrphanServer(stale.serverPid);
      notes.push(`Recovered stale state from ${stale.updatedAt}`);
    }

    const server = await startProjectServer(
      config.startCommand,
      projectRoot,
      config.healthCheckUrl
    );
    serverStop = server.stop;
    await recovery.save({
      runId,
      checkpoint: "server_started",
      updatedAt: new Date().toISOString(),
      serverPid: server.pid
    });
    emit("SERVER_READY", { pid: server.pid, url: config.healthCheckUrl });

    let lastFingerprint: string | undefined;
    let repeatedCount = 0;

    for (let i = 1; i <= config.maxIterations; i += 1) {
      completedIterations = i;
      emit("ITERATION_STARTED", { iteration: i });
      const testResult = await runPlaywrightCommand(
        config.testCommand,
        projectRoot,
        options.testCases,
        join(artifactsDir, `iteration-${i}`)
      );
      await recovery.save({
        runId,
        checkpoint: "tests_finished",
        updatedAt: new Date().toISOString(),
        serverPid: server.pid
      });

      if (testResult.ok) {
        emit("ITERATION_TEST_PASSED", { iteration: i, durationMs: testResult.durationMs });
        status = "success";
        break;
      }

      const fingerprint = fingerprintFailure(testResult.failureSummary);
      if (fingerprint === lastFingerprint) {
        repeatedCount += 1;
      } else {
        repeatedCount = 0;
      }
      lastFingerprint = fingerprint;
      emit("TEST_FAILED", {
        iteration: i,
        exitCode: testResult.exitCode,
        failureSummary: testResult.failureSummary,
        fingerprint,
        repeatedCount
      });

      if (repeatedCount >= 1) {
        notes.push("Stopped due to repeated error fingerprint");
        status = "failed";
        break;
      }

      const fix = await runAiFix(
        patchProvider,
        patchRoute.model,
        config,
        projectRoot,
        testResult.failureSummary ?? "Playwright failed"
      );
      tokenTotal += fix.usageTotalTokens;
      store.appendLlmCall({
        id: `${runId}-llm-${i}`,
        runId,
        provider: patchProvider.name,
        model: patchRoute.model,
        usageJson: JSON.stringify(fix.usageRaw),
        cost: 0,
        latencyMs: fix.latencyMs,
        createdAt: new Date().toISOString()
      });
      await recovery.save({
        runId,
        checkpoint: "patch_applied",
        updatedAt: new Date().toISOString(),
        serverPid: server.pid
      });
      emit("PATCH_APPLIED", {
        iteration: i,
        summary: fix.summary,
        editedFiles: fix.editedFiles,
        usageTokens: fix.usageTotalTokens
      });

      const gates = await runGates(projectRoot, config.validation);
      await recovery.save({
        runId,
        checkpoint: "validation_finished",
        updatedAt: new Date().toISOString(),
        serverPid: server.pid
      });
      emit("VALIDATION_PASSED", {
        iteration: i,
        gates
      });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    emit("TASK_ERROR", { message });
    notes.push(message);
    status = "aborted";
  } finally {
    if (serverStop) {
      await serverStop();
      emit("SERVER_STOPPED", {});
    }
    await recovery.clear();
    const endedAt = new Date().toISOString();
    await writeRunSummary(reportRoot, {
      runId,
      projectRoot,
      status,
      maxIterations: config.maxIterations,
      completedIterations,
      startedAt,
      endedAt,
      tokenTotal,
      notes
    });
    if (runInserted) {
      store.updateRunStatus(runId, status === "aborted" ? "aborted" : status, endedAt);
      emit("TASK_FINISHED", { status, tokenTotal, completedIterations, runId });
    }
    if (lockAcquired) {
      await lock.release();
    }
    store.close();
  }
}
