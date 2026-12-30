import { defineModule } from "@aihot/contracts/modules";

export const UPDATES_PATH = "/aihot-updates";

export const aihotSyncModule = defineModule({
  name: "aihot-sync",
  redirects: [{ match: "exact", path: UPDATES_PATH + "/", location: UPDATES_PATH, status: 308 }],
  apiPaths: [/^\/aihot-updates\/?$/],
});
