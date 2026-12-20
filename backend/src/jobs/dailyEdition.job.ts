import {
  Scheduler,
  type ScheduledJob,
} from "../engine/brain/Scheduler.js";

import {
  SCHEDULES,
} from "../config/schedules.js";

import {
  startEditionRun,
} from "../services/editionRun.service.js";

export interface DailyEditionJobDeps {

  scheduler?: Scheduler;

  // 5-field cron. Defaults to the
  // configured daily edition schedule.
  cron?: string;
}

/*
 * Wires the scheduler to the daily edition run.
 *
 * Goes through startEditionRun (the same entry point as
 * POST /api/editions/run) so the scheduled build shares the
 * one-run-at-a-time guard and the run state the campus UI
 * polls — previously it ran the workflow directly, so a manual
 * run could overlap the scheduled one and the UI never saw it.
 */
export function startDailyEditionJob(
  deps: DailyEditionJobDeps = {}
): ScheduledJob {

  const scheduler =
    deps.scheduler ??
    new Scheduler();

  const cron =
    deps.cron ??
    SCHEDULES.dailyEditionCron;

  try {

    return scheduler.schedule(
    cron,

    "daily-edition",

    async () => {

      console.log(
        "[dailyEdition.job] Starting daily edition workflow..."
      );

      try {

        const { accepted, state } =
          await startEditionRun();

        console.log(
          accepted
            ? `[dailyEdition.job] Edition run started: ${state.editionId}`
            : "[dailyEdition.job] Skipped: an edition run is already in progress."
        );

      } catch (error) {

        console.error(
          "[dailyEdition.job] Daily edition failed:",

          error instanceof Error
            ? error.message
            : error
        );
      }
    }
    );

  } catch (error) {

    // A typo'd DAILY_EDITION_CRON must not kill the whole server.
    console.error(
      `[dailyEdition.job] Invalid cron "${cron}", daily job disabled:`,
      error instanceof Error ? error.message : error
    );

    return {
      name: "daily-edition",
      stop() {},
    };
  }
}
