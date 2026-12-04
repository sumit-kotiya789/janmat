/** Starts the in-process election scheduler once per Node.js server (disable with ENABLE_SCHEDULER=false). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.ENABLE_SCHEDULER === "false") return;
  const { startCron } = await import("@/lib/cron");
  startCron();
}
