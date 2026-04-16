import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { execCommand } from "../utils/shell.js";

const ALLOWED_GATES = ["lint", "typecheck", "test"] as const;
const BLOCK_PATTERNS = [";", "&&", "||", "|", "$(", "`", "rm -rf", "git reset --hard"];

export type GateName = (typeof ALLOWED_GATES)[number];

export type GateResult = {
  gate: GateName;
  command: string;
  code: number;
  durationMs: number;
};

async function readPackageScripts(projectRoot: string): Promise<Record<string, string>> {
  const pkgPath = join(projectRoot, "package.json");
  const content = await readFile(pkgPath, "utf8");
  const parsed = JSON.parse(content) as { scripts?: Record<string, string> };
  return parsed.scripts ?? {};
}

function ensureSafeScript(script: string, gate: GateName): void {
  for (const pattern of BLOCK_PATTERNS) {
    if (script.includes(pattern)) {
      throw new Error(`Unsafe script pattern "${pattern}" in gate "${gate}"`);
    }
  }
}

export async function runGates(
  projectRoot: string,
  enabled: { runLint: boolean; runTypecheck: boolean },
  timeoutMs = 300_000
): Promise<GateResult[]> {
  const scripts = await readPackageScripts(projectRoot);
  const queue: GateName[] = [];
  if (enabled.runLint) queue.push("lint");
  if (enabled.runTypecheck) queue.push("typecheck");
  queue.push("test");

  const results: GateResult[] = [];
  for (const gate of queue) {
    const script = scripts[gate];
    if (!script) {
      throw new Error(`Missing package.json script for gate: ${gate}`);
    }
    ensureSafeScript(script, gate);
    const command = `npm run ${gate}`;
    const result = await execCommand(command, projectRoot, timeoutMs);
    results.push({
      gate,
      command,
      code: result.code,
      durationMs: result.durationMs
    });
    if (result.code !== 0) {
      throw new Error(`Gate failed: ${gate} (exit=${result.code})`);
    }
  }

  return results;
}

