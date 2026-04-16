import type { ResolvedConfig } from "../config/schema.js";
import type { LlmProvider } from "./providers/types.js";
import { OpenAiProvider } from "./providers/openai.js";
import { MockProvider } from "./providers/mock.js";

export function createProviderRegistry(config: ResolvedConfig): Record<string, LlmProvider> {
  const registry: Record<string, LlmProvider> = {
    mock: new MockProvider()
  };

  const openai = config.llm.providers.openai;
  if (openai) {
    const apiKey = process.env[openai.apiKeyEnv];
    if (apiKey) {
      registry.openai = new OpenAiProvider({
        apiKey,
        baseURL: openai.baseURL
      });
    }
  }

  return registry;
}

