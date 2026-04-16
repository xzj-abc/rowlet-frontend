import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import type { ServerHandle } from "./types.js";

async function isHealthy(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: "GET" });
    return res.ok;
  } catch {
    return false;
  }
}

export async function startProjectServer(
  command: string,
  cwd: string,
  healthCheckUrl: string,
  timeoutMs = 60_000
): Promise<ServerHandle> {
  const child = spawn(command, {
    cwd,
    shell: true,
    stdio: "inherit"
  });

  if (!child.pid) {
    throw new Error("Failed to start project server");
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (await isHealthy(healthCheckUrl)) {
      return {
        pid: child.pid,
        stop: async () => {
          child.kill("SIGTERM");
        }
      };
    }
    await sleep(1_000);
  }

  child.kill("SIGTERM");
  throw new Error(`Health check timeout: ${healthCheckUrl}`);
}

