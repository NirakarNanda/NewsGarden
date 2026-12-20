"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Play } from "lucide-react";
import { useEdition } from "@/features/editions/useEdition";
import { useEditionRun } from "@/features/editions/useEditionRun";
import { useInReviewEditions } from "@/features/editions/useInReviewEditions";
import { loadAiApiKey, saveAiApiKey, saveApprovalKey } from "@/lib/approvalKey";
import { EDITION_STAGES } from "@/lib/constants";
import { gsap } from "@/lib/gsap";
import { motionOK } from "@/lib/motion";
import CampusHUD from "./CampusHUD";

/** Shared panel surface for the right-column cards. Positioning is applied
 *  per-usage: the desktop right column is a flex column, so panels flow and
 *  grow downward instead of overlapping. */
export const panelClass =
  "rounded-[18px] border border-white/[0.07] shadow-[0_10px_30px_rgba(0,0,0,0.4)]";
export const panelBg = "linear-gradient(180deg,#171d34 0%,#0f1728 100%)";
export const ghostButton =
  "absolute grid place-items-center rounded-[11px] border border-[#3a4478]/60 bg-[#1d2545] text-[14px] text-[#e6e9ff] hover:bg-[#252f58]";

/**
 * Today's Edition — the mission-status card in the right column.
 *
 * Flow layout (no absolute children except the approval-key popup): the HUD
 * clock, approval banner, title, run buttons, progress bar, stage checklist,
 * and the View Edition link stack vertically, so nothing can overlap no
 * matter which state the newsroom is in.
 */
export default function EditionProgress() {
  const { data: ed, source } = useEdition();
  const { data: inReview } = useInReviewEditions();
  const demo = source === "mock";
  const pct = ed && ed.pagesTotal ? Math.min(100, (ed.pagesCompleted / ed.pagesTotal) * 100) : 0;
  const root = useRef<HTMLElement>(null);

  // On-demand edition runs.
  const { runState, starting, startRun } = useEditionRun();
  const [needsKey, setNeedsKey] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [aiKeyInput, setAiKeyInput] = useState("");
  const [runNote, setRunNote] = useState("");

  const busy = starting || runState.running;

  const handleRun = async (quick = false) => {
    setRunNote("");
    setNeedsKey(false);
    const result = await startRun(quick ? { mode: "quick" } : undefined);
    // The 202 carries the editionId now; link straight to the live view.
    const editionId =
      typeof result === "object" && result !== null
        ? (result as { editionId?: string }).editionId
        : undefined;
    if (result === "started" || (typeof result !== "string" && editionId)) {
      setRunNote("Edition run started.");
      if (editionId && typeof window !== "undefined") {
        window.location.href = `/edition/${editionId}/live`;
        return;
      }
    } else if (result === "running") setRunNote("A run is already in progress.");
    else if (result === "needs-key") setNeedsKey(true);
    else setRunNote("Couldn't start the run.");
  };

  const handleSaveKey = async () => {
    saveApprovalKey(keyInput.trim());
    saveAiApiKey(aiKeyInput.trim());
    setKeyInput("");
    setAiKeyInput("");
    setNeedsKey(false);
    const result = await startRun();
    if (result === "started") setRunNote("Edition run started.");
    else if (result === "needs-key") setNeedsKey(true);
    else if (result === "running") setRunNote("A run is already in progress.");
    else setRunNote("Couldn't start the run.");
  };

  // Entrance: bar fills, rows slide in, checks pop, current stage pulses.
  // Runs once an edition exists: with no edition the targets are not
  // rendered, and animating missing selectors only spams GSAP warnings.
  const editionId = ed?.editionId;
  useEffect(() => {
    if (!motionOK() || !editionId || !root.current) return;
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root.current);
      if (q(".bar-fill").length)
        gsap.from(".bar-fill", { scaleX: 0, transformOrigin: "left center", duration: 1.2, delay: 0.9, ease: "power3.out" });
      if (q(".stage-row").length)
        gsap.from(".stage-row", { x: -12, opacity: 0, stagger: 0.08, delay: 1, duration: 0.45, ease: "power2.out" });
      if (q(".stage-check").length)
        gsap.from(".stage-check", { scale: 0, rotation: -90, stagger: 0.14, delay: 1.3, duration: 0.5, ease: "back.out(2.4)" });
      if (q(".stage-ring").length)
        gsap.fromTo(".stage-ring", { scale: 1, opacity: 0.7 }, { scale: 1.9, opacity: 0, duration: 1.4, repeat: -1, ease: "power1.out" });
    }, root);
    return () => ctx.revert();
  }, [editionId]);

  return (
    <section
      ref={root}
      data-testid="panel-edition-progress"
      data-intro="panel"
      className={`${panelClass} relative flex w-full flex-col`}
      style={{ background: panelBg, padding: "8px 12px 10px" }}
    >
      <CampusHUD />

      {/* In-review banner: surfaces editions waiting for human approval. */}
      {inReview.length > 0 && (
        <Link
          href={`/edition/${inReview[0].editionId}`}
          data-testid="banner-ready-for-approval"
          className="mt-2 flex items-center gap-2 rounded-[12px] border border-amber-300/30 bg-amber-400/10 px-3 py-2 transition-colors hover:bg-amber-400/20"
        >
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-300 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-300" />
          </span>
          <span className="truncate text-[12px] font-medium text-amber-200">
            {inReview.length > 1 ? `${inReview.length} editions` : "Edition"} ready for approval
          </span>
          <span className="ml-auto flex shrink-0 items-center gap-1 text-[12px] font-medium text-amber-200">
            Review <ArrowRight size={14} />
          </span>
        </Link>
      )}

      <div className="mt-2 px-3">
        <h2 className="m-0 text-[15px] font-normal leading-5 text-[#dfe4ff]">Today&apos;s Edition</h2>
        {demo && (
          <p className="m-0 mt-1 text-[10px] uppercase tracking-[0.18em] text-[#7aa2ff]">
            Demo data
          </p>
        )}
        {ed?.aiFallback && !demo && (
          <p className="m-0 mt-1 text-[10px] uppercase tracking-[0.18em] text-[#e8b34b]">
            AI fallback used
          </p>
        )}
      </div>

      {!demo && (
        <div className="mt-1.5 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => void handleRun()}
            disabled={busy}
            title={runState.running ? "An edition run is in progress" : "Build today's edition now"}
            className="grid h-7 w-full place-items-center rounded-[9px] border border-[#3a4478]/60 bg-[#1d2545] text-[12px] text-[#e6e9ff] hover:bg-[#252f58] disabled:cursor-default disabled:opacity-60"
          >
            <span className="flex items-center gap-1.5">
              <Play size={12} />
              {starting ? "Starting…" : runState.running ? "Running…" : "Run edition"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void handleRun(true)}
            disabled={busy}
            title="Build a quick one-page edition (4 stories) and watch it live"
            data-testid="btn-quick-run"
            className="grid h-7 w-full place-items-center rounded-[9px] border border-amber-300/40 bg-amber-400/10 text-[12px] text-amber-200 hover:bg-amber-400/20 disabled:cursor-default disabled:opacity-60"
          >
            <span className="flex items-center gap-1.5">
              <Play size={12} />
              Run quick edition (1 page)
            </span>
          </button>
          {runNote && !needsKey && (
            <p className="m-0 truncate px-1 text-right text-[11px] leading-4 text-[#8f97b8]" title={runNote}>
              {runNote}
            </p>
          )}
        </div>
      )}

      {needsKey && (
        <div className="mt-2 rounded-[12px] border border-amber-300/25 bg-[#10162b] p-3">
          <p className="m-0 text-[12px] leading-4 text-[#c9cfe8]">
            <span className="font-semibold text-amber-200">Approval key required.</span> Use the
            owner key you set as <code className="text-amber-100">API_KEY</code> in your backend
            environment (Render → Environment) — it keeps random visitors from starting runs or
            approving editions. Self-hosting? Set <code className="text-amber-100">API_KEY</code>{" "}
            to any secret you invent, and get a free AI key at{" "}
            <a
              href="https://console.groq.com/keys"
              target="_blank"
              rel="noreferrer"
              className="text-sky-300 underline decoration-sky-300/40 underline-offset-2 hover:text-sky-200"
            >
              console.groq.com/keys
            </a>{" "}
            for <code className="text-amber-100">AI_API_KEY</code>.
          </p>
          <input
            type="password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && keyInput.trim()) void handleSaveKey(); }}
            placeholder="Approval key"
            autoComplete="off"
            className="mt-2 w-full rounded-lg border border-white/10 bg-[#0b0f1a] p-2 text-[12px] text-[#e6e9ff] placeholder:text-[#8f97b8]/60 focus:border-[#ffd18a]/50 focus:outline-none"
          />
          <label className="mt-3 block text-[11px] leading-4 text-[#8f97b8]">
            Your AI API key <span className="text-[#8f97b8]/70">(optional — bring your own free Groq key, used only for your run, never stored on the server)</span>
          </label>
          <input
            type="password"
            value={aiKeyInput}
            onChange={(e) => setAiKeyInput(e.target.value)}
            placeholder={loadAiApiKey() ? "AI key saved for this tab — paste to replace" : "gsk_… (free at console.groq.com/keys)"}
            autoComplete="off"
            className="mt-1 w-full rounded-lg border border-white/10 bg-[#0b0f1a] p-2 text-[12px] text-[#e6e9ff] placeholder:text-[#8f97b8]/60 focus:border-[#ffd18a]/50 focus:outline-none"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNeedsKey(false)}
              className="rounded-lg px-2.5 py-1.5 text-[12px] text-[#8f97b8] hover:text-[#e6e9ff]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSaveKey()}
              disabled={!keyInput.trim()}
              className="rounded-lg border border-[#3a4478]/60 bg-[#1d2545] px-2.5 py-1.5 text-[12px] text-[#e6e9ff] hover:bg-[#252f58] disabled:opacity-60"
            >
              Save &amp; run
            </button>
          </div>
          <p className="m-0 mt-1.5 text-[10px] leading-3 text-[#8f97b8]/80">
            Kept in this tab&apos;s session storage only.
          </p>
        </div>
      )}

      {!ed ? (
        <div className="mt-2 px-3">
          <p className="m-0 text-[13px] leading-5 text-[#c9cfe8]">
            {source === "error" ? "Couldn't reach the backend." : "No edition in production yet."}
          </p>
          {source === "error" && (
            <p className="m-0 mt-1 text-[12px] leading-5 text-[#8f97b8]">
              Progress will appear here once it&apos;s back.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="mt-2 flex items-center gap-2 px-3">
            <div className="h-[9px] flex-1 overflow-hidden rounded-full bg-[#2b3350]">
              <div className="bar-fill h-full rounded-full bg-[#8ad299] transition-[width] duration-700" style={{ width: `${pct}%` }} />
            </div>
            <span className="shrink-0 text-[12px] leading-4 text-[#c9cfe8]">
              {ed.pagesCompleted} / {ed.pagesTotal} pages
            </span>
          </div>

          <ol className="m-0 mt-1.5 list-none p-0">
            {EDITION_STAGES.map((label, i) => {
              const done = i < ed.currentStage;
              return (
                <li key={label} className="stage-row flex items-center gap-[19px] px-3" style={{ height: 26 }}>
                  {done ? (
                    <span className="stage-check grid size-5 shrink-0 place-items-center rounded-full bg-[#e3e8ff] text-[#141b33]">
                      <Check size={13} strokeWidth={3.5} />
                    </span>
                  ) : (
                    <span className="relative grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] border-[#7f88b5] text-[12px] text-[#b7bfe0]">
                      {i === ed.currentStage && <span className="stage-ring absolute inset-[-1.5px] rounded-full border border-[#8ad299]" />}
                      {i + 1}
                    </span>
                  )}
                  <span className="truncate text-[13.5px] text-[#dbe0f5]">{label}</span>
                </li>
              );
            })}
          </ol>

          <Link
            href={`/edition/${ed.editionId}`}
            className="mt-2 grid h-8 w-full place-items-center rounded-[11px] border border-[#3a4478]/60 bg-[#1d2545] text-[14px] text-[#e6e9ff] hover:bg-[#252f58]"
          >
            <span className="flex items-center gap-2">
              View Edition <ArrowRight size={15} />
            </span>
          </Link>
        </>
      )}
    </section>
  );
}
