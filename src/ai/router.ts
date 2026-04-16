import type { ResolvedConfig } from "../config/schema.js";
import type { LlmProvider } from "./providers/types.js";

function parseRoute(input: string): { provider: string; model: string } {
  const [provider, model] = input.split(":");
  if (!provider || !model) {
    throw new Error(`Invalid llm route format: ${input}`);
  }
  return { provider, model };
}

export function resolveRoute(
  config: ResolvedConfig,
  phase: "debug" | "patch" | "review"
): { provider: string; model: string } {
  const route = config.llm.routing?.[phase];
  if (!route) {
    return {
      provider: config.llm.defaultProvider,
      model: config.llm.defaultModel
    };
  }
  return parseRoute(route);
}

export function getProvider(
  registry: Record<string, LlmProvider>,
  providerName: string
): LlmProvider {
  const provider = registry[providerName];
  if (!provider) {
    throw new Error(`Provider not registered: ${providerName}`);
  }
  return provider;
}

