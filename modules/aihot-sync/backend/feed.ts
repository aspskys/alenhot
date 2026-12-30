import { z } from "zod";

export const ENTRY_LIMIT = 100;
export const POLL_MS = 120_000;
export const STALE_MS = 15 * 60_000;

const text = z.string().trim().min(1).max(1000);
const summary = z.string().trim().max(4000);
const timestamp = z.string().max(80).refine((value) => Number.isFinite(Date.parse(value)));
const webUrl = z.string().max(8000).refine((value) => {
  const parsed = URL.parse(value);
  return parsed && ["http:", "https:"].includes(parsed.protocol) && !parsed.username && !parsed.password;
});
const aihotUrl = webUrl.refine((value) => URL.parse(value)?.origin === "https://aihot.news");
const attribution = z.object({ name: text, url: webUrl });

export const entrySchema = z.object({
  id: text,
  title: text,
  summary: summary.nullable(),
  sourceName: text,
  originalUrl: webUrl.nullable(),
  aihotUrl,
  time: timestamp,
  attribution: attribution.nullable(),
});
export type FeedEntry = z.infer<typeof entrySchema>;

const originEntry = z.object({
  id: text,
  title: text,
  summary: summary.nullish(),
  source: z.object({ name: text }),
  publishedAt: timestamp.nullish(),
  discoveredAt: timestamp,
  links: z.object({ aihot: aihotUrl, original: webUrl.nullish() }),
  attribution: attribution.nullish(),
});

const upstream = z.object({ items: z.array(originEntry).max(ENTRY_LIMIT) });

export function readOriginEntries(payload: unknown): FeedEntry[] {
  const { items } = upstream.parse(payload);
  return Array.from(new Map(items.map((row) => [row.id, {
    id: row.id,
    title: row.title,
    summary: row.summary || null,
    sourceName: row.source.name,
    originalUrl: row.links.original ?? null,
    aihotUrl: row.links.aihot,
    time: row.publishedAt ?? row.discoveredAt,
    attribution: row.attribution ?? null,
  }])).values());
}
