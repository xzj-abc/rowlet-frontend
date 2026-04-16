import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadResolvedConfig } from "../config/loader.js";
import { createProviderRegistry } from "../ai/registry.js";
import { resolveRoute } from "../ai/router.js";

export async function runDoctor(projectRoot: string): Promise<void> {
  const pkg = join(projectRoot, "package.json");
  const hasPackageJson = existsSync(pkg);
  if (!hasPackageJson) {
    throw new Error(`package.json not found in project root: ${projectRoot}`);
  }

  const resolved = await loadResolvedConfig(projectRoot);
  const registry = createProviderRegistry(resolved);
  const debugRoute = resolveRoute(resolved, "debug");
  const patchRoute = resolveRoute(resolved, "patch");

  console.log("[autotest] doctor ok");
  console.log(`[autotest] provider=${resolved.llm.defaultProvider}`);
  console.log(`[autotest] model=${resolved.llm.defaultModel}`);
  console.log(`[autotest] testCases=${resolved.testCases.path}`);
  console.log(`[autotest] registeredProviders=${Object.keys(registry).join(",")}`);
  console.log(
    `[autotest] route.debug=${debugRoute.provider}:${debugRoute.model}`
  );
  console.log(
    `[autotest] route.patch=${patchRoute.provider}:${patchRoute.model}`
  );
}
