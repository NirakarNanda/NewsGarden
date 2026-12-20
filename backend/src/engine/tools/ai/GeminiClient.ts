import { GoogleGenAI } from "@google/genai";

const GEMINI_TIMEOUT_MS = 120_000;

export class GeminiClient {

  private client?: GoogleGenAI;

  private clientKey?: string;

  private getClient(): GoogleGenAI {

    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {

      throw new Error(
        "GEMINI_API_KEY is not set (required when AI_PROVIDER=gemini)"
      );
    }

    // Recreate when the key changes so a rotated key is picked up
    // (the previous cached client kept using the old key forever).
    if (!this.client || this.clientKey !== apiKey) {

      this.client = new GoogleGenAI({
        apiKey,
      });

      this.clientKey = apiKey;
    }

    return this.client;
  }

  async generateText(
    prompt: string
  ): Promise<string> {

    const model =
      process.env.GEMINI_MODEL?.trim() ||
      "gemini-3.6-flash";

    const call =
      this.getClient().interactions.create({
        model,

        input: prompt,

        // We don't need conversation memory
        // for individual newsroom decisions.
        store: false,
      });

    // Hard timeout like every other provider: a hung Gemini call
    // must not stall an edition at the reviewing stage forever.
    let timer: ReturnType<typeof setTimeout> | undefined;

    const timeout = new Promise<never>(
      (_resolve, reject) => {

        timer = setTimeout(
          () =>
            reject(
              new Error(
                `Gemini request timed out after ${GEMINI_TIMEOUT_MS}ms`
              )
            ),
          GEMINI_TIMEOUT_MS
        );
      }
    );

    try {

      const interaction =
        await Promise.race([call, timeout]);

      const text =
        interaction.output_text?.trim();

      if (!text) {

        throw new Error(
          "Gemini returned an empty response"
        );
      }

      return text;

    } finally {

      if (timer) {

        clearTimeout(timer);
      }
    }
  }
}
