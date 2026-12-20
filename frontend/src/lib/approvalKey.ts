"use client";

/**
 * Approval API key handling.
 *
 * The key is typed into the UI (ApprovalPanel / edition run control),
 * kept in this tab's sessionStorage only — never localStorage, never a
 * cookie — and sent as the `x-api-key` header on mutating requests.
 * The backend accepts requests without a key when API_KEY is unset.
 */

const STORAGE_KEY = "newsgarden.approvalKey";
const AI_KEY_STORAGE = "newsgarden.aiApiKey";

export function loadApprovalKey(): string {
  if (typeof window === "undefined") return "";
  return window.sessionStorage.getItem(STORAGE_KEY) ?? "";
}

export function saveApprovalKey(value: string): void {
  if (typeof window === "undefined") return;
  if (value) window.sessionStorage.setItem(STORAGE_KEY, value);
  else window.sessionStorage.removeItem(STORAGE_KEY);
}

export function loadAiApiKey(): string {
  if (typeof window === "undefined") return "";
  return window.sessionStorage.getItem(AI_KEY_STORAGE) ?? "";
}

export function saveAiApiKey(value: string): void {
  if (typeof window === "undefined") return;
  if (value) window.sessionStorage.setItem(AI_KEY_STORAGE, value);
  else window.sessionStorage.removeItem(AI_KEY_STORAGE);
}

export function authHeaders(key: string): Record<string, string> | undefined {
  const headers: Record<string, string> = {};
  if (key) headers["x-api-key"] = key;
  const aiKey = loadAiApiKey();
  if (aiKey) headers["x-ai-api-key"] = aiKey;
  return Object.keys(headers).length ? headers : undefined;
}
