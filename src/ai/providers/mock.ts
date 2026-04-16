import type { ChatInput, LlmProvider, LlmResponse } from "./types.js";

export class MockProvider implements LlmProvider {
  name = "mock";

  async chat(input: ChatInput): Promise<LlmResponse> {
    const prompt = input.messages.map((m) => `[${m.role}] ${m.content}`).join("\n");
    return {
      content: `MOCK_RESPONSE for model=${input.model}\n${prompt}`,
      finishReason: "stop",
      latencyMs: 1,
      usage: {
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        estimated: true
      }
    };
  }
}

