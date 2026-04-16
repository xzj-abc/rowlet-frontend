import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import YAML from "yaml";
import {
  configSchema,
  testCasesJsonSchema,
  testCasesYamlSchema,
  type ResolvedConfig,
  type TestCasesRef
} from "./schema.js";

const defaults: ResolvedConfig = {
  projectRoot: ".",
  startCommand: "npm run dev",
  healthCheckUrl: "http://localhost:5173",
  testCommand: "npx playwright test",
  maxIterations: 5,
  llm: {
    defaultProvider: "openai",
    defaultModel: "gpt-5.4-mini",
    providers: {
      openai: {
        apiKeyEnv: "OPENAI_API_KEY",
        baseURL: "https://api.openai.com/v1"
      }
    }
  },
  patch: {
    allowedPaths: ["src/**", "tests/**"],
    blockedPaths: [".env*", "package-lock.json", "pnpm-lock.yaml"]
  },
  validation: {
    runLint: true,
    runTypecheck: true
  },
  report: {
    dir: ".autotest/reports"
  },
  testCases: {
    format: "yaml",
    path: ".autotest/cases/smoke.yaml"
  }
};

type DeepValue = Record<string, unknown> | unknown[] | string | number | boolean | null;

function deepMerge<T extends DeepValue>(base: T, override: T): T {
  if (Array.isArray(base) && Array.isArray(override)) {
    return override as T;
  }
  if (
    typeof base === "object" &&
    base !== null &&
    typeof override === "object" &&
    override !== null &&
    !Array.isArray(base) &&
    !Array.isArray(override)
  ) {
    const out: Record<string, unknown> = { ...base };
    for (const [key, value] of Object.entries(override)) {
      const existing = out[key];
      if (existing === undefined) {
        out[key] = value;
      } else {
        out[key] = deepMerge(existing as DeepValue, value as DeepValue);
      }
    }
    return out as T;
  }
  return override;
}

async function readYamlFile(path: string): Promise<Record<string, unknown>> {
  const content = await readFile(path, "utf8");
  const parsed = YAML.parse(content);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`Invalid yaml object: ${path}`);
  }
  return parsed as Record<string, unknown>;
}

export async function loadResolvedConfig(projectRoot: string): Promise<ResolvedConfig> {
  const globalPath = join(homedir(), ".autotest", "config.yml");
  const projectPath = join(projectRoot, ".autotest.yml");

  const globalConfig = existsSync(globalPath)
    ? await readYamlFile(globalPath)
    : {};
  const projectConfig = existsSync(projectPath)
    ? await readYamlFile(projectPath)
    : {};

  const merged = deepMerge(
    deepMerge(defaults as DeepValue, globalConfig as DeepValue),
    projectConfig as DeepValue
  );
  const parsed = configSchema.safeParse(merged);
  if (!parsed.success) {
    throw new Error(`Config validation failed: ${parsed.error.issues[0]?.message}`);
  }

  const config = parsed.data;
  if (config.projectRoot !== ".") {
    throw new Error('projectRoot must be "." when running from target project root');
  }
  const builtInProviders = new Set(["mock"]);
  if (
    !builtInProviders.has(config.llm.defaultProvider) &&
    !config.llm.providers[config.llm.defaultProvider]
  ) {
    throw new Error(
      `Provider "${config.llm.defaultProvider}" is missing in llm.providers`
    );
  }
  return config;
}

export async function loadTestCases(
  projectRoot: string,
  ref: TestCasesRef
): Promise<Array<Record<string, unknown>>> {
  const fullPath = resolve(projectRoot, ref.path);
  if (!existsSync(fullPath)) {
    throw new Error(`Test cases file not found: ${fullPath}`);
  }

  const content = await readFile(fullPath, "utf8");
  if (ref.format === "yaml") {
    const parsedYaml = YAML.parse(content);
    const parsed = testCasesYamlSchema.safeParse(parsedYaml);
    if (!parsed.success) {
      throw new Error(`Invalid yaml test cases: ${parsed.error.issues[0]?.message}`);
    }
    return parsed.data.cases;
  }

  const parsedJsonRaw = JSON.parse(content) as unknown;
  const parsed = testCasesJsonSchema.safeParse(parsedJsonRaw);
  if (!parsed.success) {
    throw new Error(`Invalid json test cases: ${parsed.error.issues[0]?.message}`);
  }
  return parsed.data;
}
