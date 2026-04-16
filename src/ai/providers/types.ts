export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ChatInput = {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
};

export type LlmUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimated: boolean;
};

export type LlmResponse = {
  content: string;
  finishReason?: string;
  usage: LlmUsage;
  requestId?: string;
  latencyMs: number;
};

export interface LlmProvider {
  name: string;
  chat(input: ChatInput): Promise<LlmResponse>;
}

