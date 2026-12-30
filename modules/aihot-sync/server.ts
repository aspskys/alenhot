import { join } from "node:path";
import { collectionEnabled, config } from "@aihot/backend/config";
import { defineServerModule } from "@aihot/backend/modules";
import { UPDATES_PATH } from "./module.ts";
import { pageCsp, renderUpdates } from "./backend/page.ts";
import { readPublishedFeed } from "./backend/publication.ts";
import { syncFeed } from "./backend/sync.ts";

const snapshot = () => join(config.dataDir, "aihot-sync", "latest.json");
const enabled = () => process.env.AIHOT_WEB_SYNC_ENABLED === "true";

export const aihotSyncServer = defineServerModule({
  name: "aihot-sync",
  schedules: [{
    name: "aihot.web-sync",
    cron: "* * * * *",
    when: () => enabled() && collectionEnabled(),
    run: () => syncFeed(snapshot()),
    quietHeartbeatMs: 60 * 60_000,
    hasWork: (result) => (result as Awaited<ReturnType<typeof syncFeed>>).status === "updated",
  }],
  http(app) {
    app.get(UPDATES_PATH, async (_req, reply) => {
      const isEnabled = enabled();
      const feed = isEnabled ? await readPublishedFeed(snapshot()) : null;
      return reply.code(feed ? 200 : 503)
        .header("Cache-Control", "no-store")
        .header("Content-Security-Policy", pageCsp)
        .header("X-Robots-Tag", "noindex, noarchive")
        .header("X-Content-Type-Options", "nosniff")
        .header("Referrer-Policy", "no-referrer")
        .type("text/html; charset=utf-8").send(renderUpdates(feed, isEnabled));
    });
  },
});
