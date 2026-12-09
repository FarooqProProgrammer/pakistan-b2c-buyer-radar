import { inngest } from "./client";
import { getDb } from "@/db";
import {
  runDailyDigest,
  runLeadAlert,
  runReminders,
  runSignalScore,
  selectDueWatchlists,
  runWatchlistPoll,
} from "./pipeline";

export const schedulePoll = inngest.createFunction(
  { id: "schedule-poll" },
  { cron: "*/10 * * * *" },
  async ({ step }) => {
    const activeWatchlists = await step.run("load-active-watchlists", async () => {
      // Honors each watchlist's pollIntervalMinutes (hot lists can poll every 5-10m).
      return selectDueWatchlists(getDb()).map((id) => ({ id }));
    });

    if (activeWatchlists.length > 0) {
      await step.sendEvent(
        "fan-out-watchlist-polls",
        activeWatchlists.map((w) => ({
          name: "radar/watchlist.poll" as const,
          data: { watchlistId: w.id },
        }))
      );
    }

    return { scheduled: activeWatchlists.length };
  }
);

export const pollWatchlist = inngest.createFunction(
  { id: "poll-watchlist", concurrency: { limit: 3 } },
  { event: "radar/watchlist.poll" },
  async ({ event, step }) => {
    const watchlistId = Number(event.data.watchlistId);
    const { rawSignalIds } = await step.run("poll-sources", async () => {
      return runWatchlistPoll(getDb(), watchlistId);
    });

    if (rawSignalIds.length > 0) {
      await step.sendEvent(
        "fan-out-signal-scoring",
        rawSignalIds.map((rawSignalId) => ({
          name: "radar/signal.score" as const,
          data: { watchlistId, rawSignalId },
        }))
      );
    }

    return { watchlistId, queuedSignals: rawSignalIds.length };
  }
);

export const scoreSignal = inngest.createFunction(
  { id: "score-signal", concurrency: { limit: 5 } },
  { event: "radar/signal.score" },
  async ({ event, step }) => {
    const watchlistId = Number(event.data.watchlistId);
    const rawSignalId = Number(event.data.rawSignalId);

    const { leadId } = await step.run("score-intent", async () => {
      return runSignalScore(getDb(), { watchlistId, rawSignalId });
    });

    if (leadId) {
      await step.sendEvent("emit-lead-qualified", {
        name: "radar/lead.qualified",
        data: { leadId },
      });
    }

    return { leadId };
  }
);

export const dispatchLeadAlert = inngest.createFunction(
  { id: "dispatch-lead-alert" },
  { event: "radar/lead.qualified" },
  async ({ event, step }) => {
    const leadId = Number(event.data.leadId);
    return step.run("send-alerts", async () => {
      return runLeadAlert(getDb(), leadId);
    });
  }
);

export const scheduleDigest = inngest.createFunction(
  { id: "schedule-daily-digest" },
  { cron: "0 4 * * *" },
  async ({ step }) => {
    return step.run("send-daily-digest", async () => {
      return runDailyDigest(getDb());
    });
  }
);

export const sendReminders = inngest.createFunction(
  { id: "send-reminders" },
  { cron: "0 * * * *" },
  async ({ step }) => {
    return step.run("send-sla-and-follow-up-reminders", async () => {
      return runReminders(getDb());
    });
  }
);

export const functions = [
  sendReminders,
  schedulePoll,
  pollWatchlist,
  scoreSignal,
  dispatchLeadAlert,
  scheduleDigest,
];
