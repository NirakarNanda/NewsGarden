import type { AIClient } from "./AIClient.js";

import { fetchTextWithTimeout } from "../../utils/fetchWithTimeout.js";

interface OllamaResponse {
  response?: string;
  error?: string;
}

export class LocalModelClient
  implements AIClient {

  // Read at call time so .env changes apply without code edits
  // (a restart is still needed for dotenv to reload the file).
  private get baseUrl(): string {
    return (
      process.env.OLLAMA_BASE_URL ??
      "http://127.0.0.1:11434"
    ).replace(/\/+$/, "");
  }

  private get model(): string {
    return process.env.OLLAMA_MODEL ?? "qwen3:4b";
  }

  async generateText(
    prompt: string
  ): Promise<string> {

    const url =
      `${this.baseUrl}/api/generate`;

    console.log(
      `[Local Model] Calling Ollama: ${this.model}`
    );

    try {

      const response =
        await fetchTextWithTimeout(
          url,
          {
            method: "POST",

            headers: {
              "Content-Type":
                "application/json",
            },

            body: JSON.stringify({
              model:
                this.model,

              prompt,

              stream:
                false,
            }),
          }
        );

      if (!response.ok) {

        const errorText =
          response.text;

        throw new Error(
          `Ollama request failed: ${response.status} ${errorText}`
        );
      }

      let data: OllamaResponse;
      try {
        data = JSON.parse(response.text) as OllamaResponse;
      } catch {
        throw new Error("Ollama returned non-JSON response");
      }

      if (data.error) {
        throw new Error(
          `Ollama error: ${data.error}`
        );
      }

      if (
        !data.response ||
        data.response.trim() === ""
      ) {
        throw new Error(
          "Ollama returned an empty response"
        );
      }

      return data.response.trim();

    } catch (error) {

      console.error(
        "[Local Model] Ollama connection failed:",
        error instanceof Error
          ? error.message
          : error
      );

      throw error;
    }
  }
}