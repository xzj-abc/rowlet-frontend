import type { ChatInput, LlmProvider, LlmResponse } from "./types.js";

type OpenAiProviderOptions = {
  apiKey: string;
  baseURL?: string;
};

export class OpenAiProvider implements LlmProvider {
  name = "openai";
  private readonly apiKey: string;
  private readonly baseURL: string;

  constructor(options: OpenAiProviderOptions) {
    this.apiKey = options.apiKey;
    this.baseURL = options.baseURL ?? "https://api.openai.com/v1";
  }

  async chat(input: ChatInput): Promise<LlmResponse> {
    const startedAt = Date.now();
    const response = await fetch(`${this.baseURL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model: input.model,
        messages: input.messages,
        temperature: input.temperature ?? 0.1
      })
    });
    if (!response.ok) {
      throw new Error(`OpenAI API failed: ${response.status} ${response.statusText}`);
    }

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
      };
      id?: string;
    };

    const content = json.choices?.[0]?.message?.content ?? "";
    const usage = json.usage ?? {};
    return {
      content,
      finishReason: json.choices?.[0]?.finish_reason,
      requestId: json.id,
      latencyMs: Date.now() - startedAt,
      usage: {
        promptTokens: usage.prompt_tokens ?? 0,
        completionTokens: usage.completion_tokens ?? 0,
        totalTokens: usage.total_tokens ?? 0,
        estimated: false
      }
    };
  }
}

