import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, normalize } from "node:path";
import type { ResolvedConfig } from "../config/schema.js";
import type { LlmProvider } from "./providers/types.js";

type ProposedEdit = {
  path: string;
  content: string;
};

type FixProposal = {
  summary: string;
  edits: ProposedEdit[];
};

function patternToRegex(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "__DOUBLE_STAR__")
    .replace(/\*/g, "[^/]*")
    .replace(/__DOUBLE_STAR__/g, ".*");
  return new RegExp(`^${escaped}$`);
}

function matchesAny(path: string, patterns: string[]): boolean {
  return patterns.some((pattern) => patternToRegex(pattern).test(path));
}

function ensurePatchPathAllowed(path: string, config: ResolvedConfig): void {
  const normalized = normalize(path).replace(/\\/g, "/");
  if (normalized.startsWith("../") || normalized.startsWith("/")) {
    throw new Error(`Patch path out of project root: ${path}`);
  }
  if (!matchesAny(normalized, config.patch.allowedPaths)) {
    throw new Error(`Patch path not in allowedPaths: ${path}`);
  }
  if (config.patch.blockedPaths && matchesAny(normalized, config.patch.blockedPaths)) {
    throw new Error(`Patch path in blockedPaths: ${path}`);
  }
}

function parseFixProposal(text: string): FixProposal {
  const fenced = text.match(/```json([\s\S]*?)```/);
  const payload = fenced ? fenced[1] : text;
  const parsed = JSON.parse(payload.trim()) as FixProposal;
  if (!Array.isArray(parsed.edits)) {
    throw new Error("AI fix proposal missing edits");
  }
  return parsed;
}

export async function runAiFix(
  provider: LlmProvider,
  model: string,
  config: ResolvedConfig,
  projectRoot: string,
  failureSummary: string
): Promise<{
  summary: string;
  editedFiles: string[];
  usageTotalTokens: number;
  latencyMs: number;
  usageRaw: Record<string, unknown>;
}> {
  const prompt = [
    "You are a code fixer.",
    "Return JSON only:",
    '{"summary":"...", "edits":[{"path":"src/..","content":"full file content"}]}',
    "Keep edits minimal.",
    `Failure: ${failureSummary}`
  ].join("\n");

  const resp = await provider.chat({
    model,
    temperature: 0.1,
    messages: [{ role: "user", content: prompt }]
  });
  const proposal = parseFixProposal(resp.content);

  const editedFiles: string[] = [];
  for (const edit of proposal.edits) {
    ensurePatchPathAllowed(edit.path, config);
    const abs = join(projectRoot, edit.path);
    const parent = dirname(abs);
    await mkdir(parent, { recursive: true });
    let existing = "";
    try {
      existing = await readFile(abs, "utf8");
    } catch {
      existing = "";
    }
    if (existing !== edit.content) {
      await writeFile(abs, edit.content, "utf8");
      editedFiles.push(edit.path);
    }
  }

  return {
    summary: proposal.summary ?? "AI patch applied",
    editedFiles,
    usageTotalTokens: resp.usage.totalTokens,
    latencyMs: resp.latencyMs,
    usageRaw: {
      promptTokens: resp.usage.promptTokens,
      completionTokens: resp.usage.completionTokens,
      totalTokens: resp.usage.totalTokens,
      estimated: resp.usage.estimated
    }
  };
}
