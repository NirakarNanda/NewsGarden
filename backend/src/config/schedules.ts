export const SCHEDULES = {

  // Cron expression for the daily edition run.
  // Default: every day at 07:00.
  dailyEditionCron:
    process.env.DAILY_EDITION_CRON ?? "0 7 * * *",

  // How often agents report they are alive.
  heartbeatIntervalMs: (() => {
    const raw = Number(process.env.HEARTBEAT_INTERVAL_MS);
    return Number.isFinite(raw) && raw >= 1000
      ? Math.floor(raw)
      : 15000;
  })(),
};
