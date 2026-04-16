import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { TestCase, TestRunResult } from "./types.js";

function summarizeCases(cases: TestCase[]): string {
  const ids = cases
    .map((c) => (typeof c.id === "string" ? c.id : "unknown"))
    .slice(0, 20);
  return `cases=${cases.length} ids=${ids.join(",")}`;
}

export async function runPlaywrightCommand(
  command: string,
  cwd: string,
  cases: TestCase[],
  artifactsDir: string
): Promise<TestRunResult> {
  await mkdir(artifactsDir, { recursive: true });
  const metaPath = join(artifactsDir, "cases_summary.txt");
  await writeFile(metaPath, summarizeCases(cases), "utf8");

  const startedAt = Date.now();
  const result = await new Promise<{ code: number }>((resolve) => {
    const child = spawn(command, {
      cwd,
      shell: true,
      stdio: "inherit"
    });
    child.on("close", (code) => resolve({ code: code ?? 1 }));
  });

  const ok = result.code === 0;
  return {
    ok,
    exitCode: result.code,
    durationMs: Date.now() - startedAt,
    failureSummary: ok ? undefined : "Playwright command failed",
    artifacts: [metaPath]
  };
}

