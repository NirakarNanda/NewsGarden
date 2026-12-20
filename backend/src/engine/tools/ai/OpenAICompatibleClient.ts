import type { AIClient } from "./AIClient.js";

import { fetchTextWithTimeout } from "../../utils/fetchWithTimeout.js";
import { currentAiKey } from "../../../utils/aiKeyContext.js";

interface ChatCompletionsResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    message?: string;
  };
}

/*
 * Any HTTP API that speaks the OpenAI
 * chat-completions format:
 *
 *   POST {AI_BASE_URL}/chat/completions
 *
 * This one client covers Groq, OpenRouter,
 * Cerebras, Together, DeepSeek, Fireworks,
 * and any other OpenAI-compatible endpoint.
 *
 * Required env:
 *   AI_PROVIDER=openai
 *   AI_BASE_URL  e.g. https://api.groq.com/openai/v1
 *   AI_API_KEY   provider key (read at call time)
 *   AI_MODEL     e.g. llama-3.3-70b-versatile
 */
export class OpenAICompatibleClient implements AIClient {
  private baseUrl(): string {
    const raw = process.env.AI_BASE_URL?.trim();

    if (!raw) {
      throw new Error("AI_BASE_URL is not set " + "(required when AI_PROVIDER=openai)");
    }

    return raw.replace(/\/+$/, "");
  }

  private apiKey(): string {
    const key = currentAiKey() ?? process.env.AI_API_KEY?.trim();

    if (!key) {
      throw new Error("AI_API_KEY is not set " + "(required when AI_PROVIDER=openai)");
    }

    return key;
  }

  private model(): string {
    const model = process.env.AI_MODEL?.trim();

    if (!model) {
      throw new Error("AI_MODEL is not set " + "(required when AI_PROVIDER=openai)");
    }

    return model;
  }

  async generateText(prompt: string): Promise<string> {
    const model = this.model();

    const url = `${this.baseUrl()}/chat/completions`;

    console.log(`[OpenAI-compatible] Calling ${model}`);

    let response: { ok: boolean; status: number; text: string };

    try {
      // Hard timeout covering headers AND body: a hung provider
      // call must never stall an edition forever.
      // Timeout -> retry -> caller fallback.
      response = await fetchTextWithTimeout(url, {
        method: "POST",

        headers: {
          "Content-Type": "application/json",

          Authorization: `Bearer ${this.apiKey()}`,
        },

        body: JSON.stringify({
          model,

          messages: [
            {
              role: "user",
              content: prompt,
            },
          ],

          stream: false,
        }),
      });
    } catch (error) {
      throw new Error(
        "AI provider request failed: " + (error instanceof Error ? error.message : String(error)),
        { cause: error },
      );
    }

    if (!response.ok) {
      const errorText = response.text;

      if (response.status === 401) {
        throw new Error("AI provider rejected the API key " + `(401): ${errorText}`);
      }

      if (response.status === 429) {
        throw new Error("AI provider rate limit exceeded " + `(429): ${errorText}`);
      }

      throw new Error("AI provider request failed: " + `${response.status} ${errorText}`);
    }

    let data: ChatCompletionsResponse;
    try {
      data = JSON.parse(response.text) as ChatCompletionsResponse;
    } catch {
      throw new Error("AI provider returned non-JSON response");
    }

    if (data.error?.message) {
      throw new Error(`AI provider error: ${data.error.message}`);
    }

    const content = data.choices?.[0]?.message?.content?.trim();

    if (!content) {
      throw new Error("AI provider returned an empty response");
    }

    return content;
  }
}
