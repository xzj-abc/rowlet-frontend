import { constants } from "node:fs";
import { mkdir, open, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export type RunLock = {
  pid: number;
  runId: string;
  startedAt: string;
};

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export class RunLockManager {
  private readonly lockPath: string;

  constructor(projectRoot: string) {
    this.lockPath = join(projectRoot, ".autotest", "run.lock");
  }

  async acquire(lock: RunLock): Promise<void> {
    const payload = JSON.stringify(lock, null, 2);
    await mkdir(dirname(this.lockPath), { recursive: true });
    try {
      const handle = await open(this.lockPath, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, 0o644);
      await handle.writeFile(payload, "utf8");
      await handle.close();
      return;
    } catch {
      const stale = await this.read();
      if (!stale) {
        throw new Error("Run lock exists and cannot be read");
      }
      if (isProcessAlive(stale.pid)) {
        throw new Error(`Another run is active (pid=${stale.pid}, runId=${stale.runId})`);
      }
      await rm(this.lockPath, { force: true });
      await writeFile(this.lockPath, payload, "utf8");
    }
  }

  async read(): Promise<RunLock | null> {
    try {
      const content = await readFile(this.lockPath, "utf8");
      const parsed = JSON.parse(content) as RunLock;
      if (!parsed.pid || !parsed.runId) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  async release(): Promise<void> {
    await rm(this.lockPath, { force: true });
  }
}
