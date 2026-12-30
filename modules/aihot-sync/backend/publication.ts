import { STALE_MS, type FeedEntry } from "./feed.ts";
import { readState } from "./state.ts";

interface PublishedFeed {
  readonly items: readonly FeedEntry[];
  readonly validatedAt: number;
}

/** The authorized web display reads only a recent snapshot, independent of the engine's own feeds. */
export async function readPublishedFeed(file: string, now = Date.now()): Promise<PublishedFeed | null> {
  const { items, validatedAt } = await readState(file);
  if (validatedAt === null || now - validatedAt >= STALE_MS) return null;
  return { items, validatedAt };
}
