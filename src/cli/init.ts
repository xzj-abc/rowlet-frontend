import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { existsSync } from "node:fs";

const TEMPLATE = `projectRoot: .
startCommand: npm run dev
healthCheckUrl: http://localhost:5173
testCommand: npx playwright test
maxIterations: 5
llm:
  defaultProvider: openai
  defaultModel: gpt-5.4-mini
  providers:
    openai:
      apiKeyEnv: OPENAI_API_KEY
patch:
  allowedPaths:
    - src/**
    - tests/**
validation:
  runLint: true
  runTypecheck: true
report:
  dir: .autotest/reports
testCases:
  format: yaml
  path: .autotest/cases/smoke.yaml
`;

export async function runInit(projectRoot: string): Promise<void> {
  const configPath = join(projectRoot, ".autotest.yml");
  const caseDir = join(projectRoot, ".autotest", "cases");
  const casePath = join(caseDir, "smoke.yaml");

  if (existsSync(configPath)) {
    throw new Error(`Config already exists: ${configPath}`);
  }

  await mkdir(caseDir, { recursive: true });
  await writeFile(configPath, TEMPLATE, "utf8");

  if (!existsSync(casePath)) {
    await writeFile(
      casePath,
      `cases:
  - id: smoke-home
    title: home should load
    steps:
      - action: goto
        url: /
      - action: expectTitleContains
        value: Home
`,
      "utf8"
    );
  }

  console.log(`[autotest] created ${configPath}`);
}

