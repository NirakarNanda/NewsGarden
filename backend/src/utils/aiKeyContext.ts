import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Per-run bring-your-own AI key. A user may send their own provider key
 * (x-ai-api-key header) when starting an edition run; it lives only in
 * this async context for that run — never stored, never logged.
 */
const storage = new AsyncLocalStorage<string>();

export function runWithAiKey<T>(key: string | undefined, fn: () => T): T {
  const trimmed = key?.trim();
  return trimmed ? storage.run(trimmed, fn) : fn();
}

export function currentAiKey(): string | undefined {
  return storage.getStore();
}
