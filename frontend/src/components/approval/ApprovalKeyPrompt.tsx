"use client";

import { useState } from "react";
import { saveApprovalKey } from "@/lib/approvalKey";

/**
 * Inline approval-key entry shown after a mutating call returns 401.
 * Saves the key (sessionStorage) and retries the original action.
 */
export default function ApprovalKeyPrompt({
  onRetry,
}: {
  onRetry: (key: string) => void;
}) {
  const [keyInput, setKeyInput] = useState("");

  const save = () => {
    const key = keyInput.trim();
    if (!key) return;
    saveApprovalKey(key);
    setKeyInput("");
    onRetry(key);
  };

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <label className="text-xs text-[#b8c0dc]" htmlFor="approval-key-prompt">
        Approval key
      </label>
      <input
        id="approval-key-prompt"
        type="password"
        value={keyInput}
        onChange={(e) => setKeyInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
        }}
        placeholder="Backend API_KEY"
        autoComplete="off"
        className="rounded-lg border border-white/10 bg-[#0b0f1a] px-2 py-1 text-xs text-[#e6e9ff] placeholder:text-[#8f97b8]/60 focus:border-[#ffd18a]/50 focus:outline-none"
      />
      <button
        type="button"
        disabled={!keyInput.trim()}
        onClick={save}
        className="rounded-lg border border-[#3a4478]/60 bg-[#1d2545] px-2.5 py-1 text-xs text-[#e6e9ff] hover:bg-[#252f58] disabled:opacity-40"
      >
        Save &amp; retry
      </button>
    </div>
  );
}
