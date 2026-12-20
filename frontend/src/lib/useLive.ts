"use client";

import { useEffect, useRef, useState } from "react";
import { USE_MOCK } from "@/lib/api";
import { reportChannel } from "@/lib/connection";
import { onNewsEvent, type NewsEvent } from "@/lib/socket";

/**
 * Where the on-screen data came from:
 * - "mock"  — NEXT_PUBLIC_USE_MOCK=true; `data` is demo content.
 * - "api"   — the last poll succeeded; `data` is real.
 * - "error" — the backend is unreachable; `data` is the empty fallback,
 *             so components render a real empty/error state instead of
 *             pretending demo data is live.
 *
 * Refresh strategy (SSE-first): data refreshes immediately when a
 * matching realtime event arrives (see `refreshOnEvent`), plus a slow
 * safety poll (default 30s) for environments without SSE. Every tick
 * reports to the global connection store (see lib/connection), and
 * lib/api logs a dev-only warning once per failing endpoint.
 */

export type LiveSource = "mock" | "api" | "error";

export interface LiveResult<T> {
  data: T;
  source: LiveSource;
}

export interface UseLiveOptions {
  /** Safety-net poll cadence. Defaults to 30s; SSE events refresh sooner. */
  intervalMs?: number;
  /**
   * When set, a matching realtime event triggers an immediate refetch.
   * Throttled by `eventThrottleMs` so a busy newsroom doesn't stampede.
   */
  refreshOnEvent?: (event: NewsEvent) => boolean;
  /** Minimum ms between event-triggered refetches. Default 2000. */
  eventThrottleMs?: number;
}

const DEFAULT_INTERVAL_MS = 30_000;
const DEFAULT_EVENT_THROTTLE_MS = 2_000;

/*
 * Shared per-channel store: many components subscribe to the same
 * channel (campus footer halves, sidebar, dispatch panel...).
 * Previously each mounted its own poller — up to ~4x duplicate
 * requests. Now the first subscriber owns the poll/SSE refresh
 * and everyone shares the result; the last unmount tears it down.
 */
interface ChannelEntry {
  data: unknown;
  source: LiveSource;
  subscribers: Set<() => void>;
  teardown: () => void;
}

const channels = new Map<string, ChannelEntry>();

function startChannel<T>(
  channel: string,
  fetcher: () => Promise<T>,
  fallback: T,
  options: UseLiveOptions
): ChannelEntry {
  const {
    intervalMs = DEFAULT_INTERVAL_MS,
    refreshOnEvent,
    eventThrottleMs = DEFAULT_EVENT_THROTTLE_MS,
  } = options;

  const entry: ChannelEntry = {
    data: fallback,
    source: USE_MOCK ? "mock" : "api",
    subscribers: new Set(),
    teardown: () => {},
  };

  if (USE_MOCK) return entry;

  let alive = true;
  let lastFetchAt = 0;
  let lastSerialized: string | undefined;

  const notify = () => entry.subscribers.forEach((fn) => fn());

  const tick = async () => {
    lastFetchAt = Date.now();
    try {
      const next = await fetcher();
      if (!alive) return;
      const serialized = JSON.stringify(next);
      if (serialized !== lastSerialized) {
        lastSerialized = serialized;
        entry.data = next;
      }
      entry.source = "api";
      reportChannel(channel, true);
      notify();
    } catch {
      if (!alive) return;
      lastSerialized = undefined;
      entry.data = fallback;
      entry.source = "error";
      reportChannel(channel, false);
      notify();
    }
  };

  void tick();
  const id = setInterval(tick, intervalMs);

  const stopEvents = refreshOnEvent
    ? onNewsEvent((event) => {
        if (!refreshOnEvent(event)) return;
        if (Date.now() - lastFetchAt < eventThrottleMs) return;
        void tick();
      })
    : undefined;

  entry.teardown = () => {
    alive = false;
    clearInterval(id);
    stopEvents?.();
  };

  return entry;
}

export function useLive<T>(
  channel: string,
  fetcher: () => Promise<T>,
  fallback: T,
  options: UseLiveOptions = {}
): LiveResult<T> {
  const [, setVersion] = useState(0);

  // Keep latest fetcher/options for the channel owner without
  // restarting the shared poller on every render.
  const latest = useRef({ fetcher, fallback, options });
  latest.current = { fetcher, fallback, options };

  useEffect(() => {
    let entry = channels.get(channel);
    if (!entry) {
      entry = startChannel(
        channel,
        () => latest.current.fetcher(),
        latest.current.fallback,
        latest.current.options
      );
      channels.set(channel, entry);
    }
    const subscriber = () => setVersion((v) => v + 1);
    entry.subscribers.add(subscriber);
    // Sync with data that arrived before this mount.
    subscriber();
    return () => {
      entry.subscribers.delete(subscriber);
      if (entry.subscribers.size === 0) {
        entry.teardown();
        channels.delete(channel);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel]);

  const entry = channels.get(channel);
  return {
    data: (entry?.data as T | undefined) ?? fallback,
    source: entry?.source ?? (USE_MOCK ? "mock" : "api"),
  };
}
