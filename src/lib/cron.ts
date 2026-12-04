import cron from "node-cron";
import { runScheduler } from "@/lib/scheduler";

const g = globalThis as unknown as { __inkCron?: boolean };

/** Runs the scheduler every minute. One timer per process even across dev reloads; runs never overlap. */
export function startCron() {
  if (g.__inkCron) return;
  g.__inkCron = true;
  let running = false;
  cron.schedule("* * * * *", async () => {
    if (running) return;
    running = true;
    try {
      const r = await runScheduler();
      if (r.started || r.closed) console.info(`[scheduler] opened ${r.started}, closed ${r.closed}`);
    } catch (err) {
      console.error("[scheduler] run failed", err);
    } finally {
      running = false;
    }
  });
  console.info("[scheduler] started (every minute)");
}
