import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadResolvedConfig, loadTestCases } from "../config/loader.js";
import { createProviderRegistry } from "../ai/registry.js";
import { getProvider, resolveRoute } from "../ai/router.js";
import { runTask } from "../orchestrator/run-task.js";
import { EventBus } from "../event-bus/bus.js";
import { startUiServer } from "../ui/server.js";
import { openBrowser } from "../ui/open-browser.js";

export async function runRun(
  projectRoot: string,
  uiEnabled: boolean,
  uiPort: number
): Promise<void> {
  const pkg = join(projectRoot, "package.json");
  if (!existsSync(pkg)) {
    throw new Error(
      `autotest must run in project root (package.json missing): ${projectRoot}`
    );
  }

  const config = await loadResolvedConfig(projectRoot);
  const testCases = await loadTestCases(projectRoot, config.testCases);
  const registry = createProviderRegistry(config);
  const debugRoute = resolveRoute(config, "debug");
  const debugProvider = getProvider(registry, debugRoute.provider);

  console.log("[autotest] run started");
  console.log(`[autotest] projectRoot=${projectRoot}`);
  console.log(`[autotest] maxIterations=${config.maxIterations}`);
  console.log(`[autotest] cases=${testCases.length}`);
  console.log(
    `[autotest] route.debug=${debugRoute.provider}:${debugRoute.model}`
  );
  if (uiEnabled) {
    console.log(`[autotest] ui enabled at http://localhost:${uiPort}`);
  }
  console.log(`[autotest] provider.debug=${debugProvider.name}`);

  let uiServer: import("node:http").Server | undefined;
  const eventBus = new EventBus();
  try {
    if (uiEnabled) {
      uiServer = startUiServer(uiPort, eventBus);
      const uiUrl = `http://localhost:${uiPort}`;
      console.log(`[autotest] ui server started at ${uiUrl}`);
      try {
        await openBrowser(uiUrl);
        console.log(`[autotest] browser opened: ${uiUrl}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`[autotest] failed to open browser automatically: ${message}`);
      }
    }
    await runTask({
      projectRoot,
      config,
      testCases,
      uiEnabled,
      uiPort,
      eventBus
    });
  } finally {
    if (uiServer) {
      uiServer.close();
      console.log("[autotest] ui server stopped");
    }
  }
}
