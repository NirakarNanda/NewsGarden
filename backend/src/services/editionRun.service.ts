import {
  DailyEditionWorkflow,
  type DailyEditionOptions,
} from "../engine/workflows/DailyEditionWorkflow.js";

import {
  EditionManager,
} from "../engine/brain/EditionManager.js";

import { eventBus } from "../engine/events/EventBus.js";
import { Edition } from "../models/Edition.js";

export type EditionRunStatus =
  | "running"
  | "succeeded"
  | "failed";

export interface EditionRunState {
  running: boolean;

  status: EditionRunStatus | "idle";

  startedAt?: string;

  finishedAt?: string;

  editionId?: string;

  error?: string;
}

const idle: EditionRunState = {
  running: false,
  status: "idle",
};

let state: EditionRunState = { ...idle };

/*
 * On-demand edition run (POST /api/editions/run).
 *
 * At most one run at a time: a second request while a run is
 * active gets a 409. The workflow runs in the background; the
 * caller gets 202 immediately and can poll GET /api/editions/run
 * for progress.
 */
export function getEditionRunState(): EditionRunState {
  return { ...state };
}

/*
 * Called during server shutdown. Marks an active run as failed so
 * the campus UI shows a terminal state instead of "running"
 * forever; the workflow's own error handling persists what it can.
 */
export function cancelEditionRun(): boolean {

  if (!state.running) {

    return false;
  }

  state = {
    running: false,
    status: "failed",
    startedAt: state.startedAt,
    finishedAt: new Date().toISOString(),
    error: "Server shutting down.",
  };

  console.log(
    "[editionRun] Active run cancelled by shutdown."
  );

  return true;
}

export interface EditionRunOptions {
  maxArticles?: number;
  articlesPerPage?: number;
  mode?: "quick";
}

export async function startEditionRun(
  options: EditionRunOptions = {}
): Promise<{
  accepted: boolean;
  state: EditionRunState;
}> {

  if (state.running) {

    return {
      accepted: false,
      state: getEditionRunState(),
    };
  }

  // Quick mode: 4 stories on a single page. Full mode: a 4-6 page
  // newspaper (20 stories, 4 per page = 5 pages) whose pages are
  // approved one by one, then assembled by the compiler agent.
  const isQuick = options.mode === "quick";
  const workflowOptions: DailyEditionOptions = {
    maxArticles: isQuick ? 4 : (options.maxArticles ?? 20),
    articlesPerPage: isQuick ? 4 : (options.articlesPerPage ?? 4),
  };

  // Reserve the run slot synchronously, before any await: two
  // concurrent POSTs must not both pass the running check above
  // while the first is still creating its edition.
  const startedAt = new Date().toISOString();
  state = {
    running: true,
    status: "running",
    startedAt,
  };

  // Create the edition first so the 202 response carries the editionId
  // immediately; the build then continues in the background.
  const editionManager = new EditionManager();
  const today = new Date();
  const title = isQuick
    ? `NewsGarden Quick — ${today.toISOString().slice(0, 10)}`
    : `NewsGarden — ${today.toISOString().slice(0, 10)}`;
  let editionId: string;
  try {
    const edition = await editionManager.createEdition(title, today);
    editionId = edition.editionId;
  } catch (error) {
    // Release the reservation so a later run can start.
    state = {
      running: false,
      status: "failed",
      startedAt,
      finishedAt: new Date().toISOString(),
      error: error instanceof Error ? error.message : String(error),
    };
    throw error;
  }

  state = {
    running: true,
    status: "running",
    startedAt,
    editionId,
  };

  const workflow = new DailyEditionWorkflow();

  void workflow
    .run({ ...workflowOptions, editionId, title })
    .then((summary) => {

      state = {
        running: false,
        status: "succeeded",
        startedAt: state.startedAt,
        finishedAt: new Date().toISOString(),
        editionId: summary.editionId,
      };

      console.log(
        `[editionRun] Run finished: edition ${summary.editionId} ` +
        `(${summary.storiesCompleted.length} stories, ${summary.pageCount} pages).`
      );

    })
    .catch((error: unknown) => {

      const message =
        error instanceof Error
          ? error.message
          : String(error);

      state = {
        running: false,
        status: "failed",
        startedAt: state.startedAt,
        finishedAt: new Date().toISOString(),
        editionId,
        error: message,
      };

      // Mark the edition itself failed (any pipeline stage), so it
      // doesn't sit in-progress forever. Best-effort.
      void new EditionManager()
        .markEditionFailed(editionId, message)
        .catch(() => {});

      // Persist the failure so the live view can surface it with a Retry.
      eventBus.emit("EDITION_RUN_FAILED", {
        editionId,
        error: message,
        at: new Date().toISOString(),
      });

      console.error(
        "[editionRun] Run failed:",
        message
      );
    });

  return {
    accepted: true,
    state: getEditionRunState(),
  };
}

/**
 * Startup recovery: a deploy/restart mid-run orphans the edition in
 * draft/in-progress with nobody building it (UI stuck on "collecting").
 * Mark those failed so the user can simply run again.
 */
export async function recoverInterruptedEditions(): Promise<number> {
  const result = await Edition.updateMany(
    { status: { $in: ["draft", "in-progress"] } },
    {
      $set: {
        status: "failed",
        failureReason: "Interrupted by a server restart/deploy. Run the edition again.",
      },
    }
  );
  return result.modifiedCount;
}
