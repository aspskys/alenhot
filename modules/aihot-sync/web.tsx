import { IconList } from "../../apps/web/app/components/icons.tsx";
import { defineWebModule } from "@aihot/web/modules";
import { UPDATES_PATH } from "./module.ts";

export const aihotSyncWeb = defineWebModule({
  name: "aihot-sync",
  sidebar: {
    sectionKey: "content",
    section: "内容",
    items: [{ to: UPDATES_PATH, label: "AIHOT 动态", icon: IconList, nofollow: true }],
  },
  tools: [{ to: UPDATES_PATH, label: "AIHOT 动态", icon: <IconList size={20} />, nofollow: true }],
});
