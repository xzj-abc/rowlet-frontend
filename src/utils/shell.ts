import { spawn } from "node:child_process";

export type ExecResult = {
  code: number;
  stdout: string;
  stderr: string;
  durationMs: number;
};

export async function execCommand(
  command: string,
  cwd: string,
  timeoutMs?: number
): Promise<ExecResult> {
  const startedAt = Date.now();
  return await new Promise<ExecResult>((resolve, reject) => {
    const child = spawn(command, { cwd, shell: true });
    let stdout = "";
    let stderr = "";
    let settled = false;

    const timer =
      timeoutMs && timeoutMs > 0
        ? setTimeout(() => {
            if (!settled) {
              child.kill("SIGTERM");
              settled = true;
              resolve({
                code: 124,
                stdout,
                stderr: `${stderr}\nCommand timeout after ${timeoutMs}ms`,
                durationMs: Date.now() - startedAt
              });
            }
          }, timeoutMs)
        : undefined;

    child.stdout.on("data", (chunk: Buffer) => {
      const value = chunk.toString();
      stdout += value;
      process.stdout.write(value);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      const value = chunk.toString();
      stderr += value;
      process.stderr.write(value);
    });

    child.on("error", (error) => {
      if (timer) clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(error);
      }
    });

    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve({
          code: code ?? 1,
          stdout,
          stderr,
          durationMs: Date.now() - startedAt
        });
      }
    });
  });
}

