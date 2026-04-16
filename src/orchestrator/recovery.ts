import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export type RecoveryCheckpoint =
  | "server_started"
  | "tests_finished"
  | "patch_applied"
  | "validation_finished";

export type RecoveryState = {
  runId: string;
  checkpoint: RecoveryCheckpoint;
  updatedAt: string;
  serverPid?: number;
};

export class RecoveryManager {
  private readonly statePath: string;

  constructor(projectRoot: string) {
    this.statePath = join(projectRoot, ".autotest", "recovery.json");
  }

  async save(state: RecoveryState): Promise<void> {
    await mkdir(dirname(this.statePath), { recursive: true });
    await writeFile(this.statePath, JSON.stringify(state, null, 2), "utf8");
  }

  async read(): Promise<RecoveryState | null> {
    try {
      const content = await readFile(this.statePath, "utf8");
      return JSON.parse(content) as RecoveryState;
    } catch {
      return null;
    }
  }

  async clear(): Promise<void> {
    await rm(this.statePath, { force: true });
  }

  async cleanupOrphanServer(serverPid?: number): Promise<void> {
    if (!serverPid) return;
    try {
      process.kill(serverPid, "SIGTERM");
    } catch {
      // Ignore if process already exited.
    }
  }
}
