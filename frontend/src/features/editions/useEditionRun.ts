"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, USE_MOCK, apiGet, apiPost } from "@/lib/api";
import { authHeaders, loadApprovalKey } from "@/lib/approvalKey";

/**
 * On-demand edition runs (POST /api/editions/run).
 *
 * - `runState` polls GET /api/editions/run every 15s (open endpoint,
 *   no key needed) so the UI can disable the button while a run is
 *   active. Skipped entirely in demo mode.
 * - `startRun()` POSTs with the stored approval key (if any).
 *   Resolves to "started" (202), "running" (409), "needs-key" (401),
 *   or "error".
 */

export interface EditionRunState {
  running: boolean;
  status: "idle" | "running" | "succeeded" | "failed";
  startedAt?: string;
  finishedAt?: string;
  editionId?: string;
  error?: string;
}

export type StartRunResult = "started" | "running" | "needs-key" | "error";

const POLL_MS = 15_000;

const IDLE: EditionRunState = { running: false, status: "idle" };

async function fetchRunState(): Promise<EditionRunState> {
  const raw = await apiGet<{ success: boolean; data: EditionRunState }>(
    "/api/editions/run"
  );
  return raw.data ?? IDLE;
}

/*
 * Shared run-state poller: sidebar, footer halves and the
 * production board all subscribe; previously each polled
 * GET /api/editions/run every 15s independently.
 */
let sharedState: EditionRunState = IDLE;
const sharedSubscribers = new Set<(s: EditionRunState) => void>();
let sharedTimer: ReturnType<typeof setInterval> | null = null;

function publishShared(next: EditionRunState) {
  sharedState = next;
  sharedSubscribers.forEach((fn) => fn(next));
}

async function tickShared() {
  try {
    publishShared(await fetchRunState());
  } catch {
    // Unreachable backend: keep last state; connection pill signals it.
  }
}

export function useEditionRun() {
  const [runState, setRunState] = useState<EditionRunState>(sharedState);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (USE_MOCK) return;
    sharedSubscribers.add(setRunState);
    setRunState(sharedState);
    if (sharedTimer === null) {
      void tickShared();
      sharedTimer = setInterval(tickShared, POLL_MS);
    }
    return () => {
      sharedSubscribers.delete(setRunState);
      if (sharedSubscribers.size === 0 && sharedTimer !== null) {
        clearInterval(sharedTimer);
        sharedTimer = null;
      }
    };
  }, []);

  const refresh = useCallback(async () => {
    if (USE_MOCK) return;
    await tickShared();
  }, []);

  const startRun = useCallback(
    async (options?: {
      maxArticles?: number;
      articlesPerPage?: number;
      mode?: "quick";
    }): Promise<StartRunResult & { editionId?: string }> => {
      setStarting(true);
      try {
        const raw = await apiPost<{ success: boolean; data: EditionRunState }>(
          "/api/editions/run",
          options ?? undefined,
          {
            headers: authHeaders(loadApprovalKey()),
          }
        );
        await refresh();
        const editionId = raw?.data?.editionId;
        return Object.assign("started" as StartRunResult, { editionId });
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          await refresh();
          return "running";
        }
        if (e instanceof ApiError && e.status === 401) return "needs-key";
        return "error";
      } finally {
        setStarting(false);
      }
    },
    [refresh]
  );

  return { runState, starting, startRun, refresh };
}
