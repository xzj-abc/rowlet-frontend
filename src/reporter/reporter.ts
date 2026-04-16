import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export type RunSummary = {
  runId: string;
  projectRoot: string;
  status: "success" | "failed" | "aborted";
  maxIterations: number;
  completedIterations: number;
  startedAt: string;
  endedAt: string;
  tokenTotal: number;
  notes: string[];
};

export async function writeRunSummary(
  reportDir: string,
  summary: RunSummary
): Promise<void> {
  const runDir = join(reportDir, summary.runId);
  await mkdir(runDir, { recursive: true });

  const jsonPath = join(runDir, "summary.json");
  await writeFile(jsonPath, JSON.stringify(summary, null, 2), "utf8");

  const md = [
    `# Run Summary`,
    ``,
    `- runId: ${summary.runId}`,
    `- status: ${summary.status}`,
    `- maxIterations: ${summary.maxIterations}`,
    `- completedIterations: ${summary.completedIterations}`,
    `- tokenTotal: ${summary.tokenTotal}`,
    `- startedAt: ${summary.startedAt}`,
    `- endedAt: ${summary.endedAt}`,
    ``,
    `## Notes`,
    ...summary.notes.map((n) => `- ${n}`)
  ].join("\n");

  const mdPath = join(runDir, "summary.md");
  await writeFile(mdPath, md, "utf8");
}

