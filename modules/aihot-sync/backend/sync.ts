import { POLL_MS, readOriginEntries } from "./feed.ts";
import { readState, writeState } from "./state.ts";

const FEED_URL = "https://aihot.news/api/v1/items?mode=all&window=7d&limit=100";
const COOLDOWN_MS = 60 * 60_000;
const MAX_BODY_BYTES = 2 * 1024 * 1024;

interface SyncOptions {
  now?: number;
  request?: typeof fetch;
}

interface SyncResult {
  status: "updated" | "unchanged" | "waiting";
  count: number;
}

function cooldown(response: Response, now: number): number {
  const retry = response.headers.get("retry-after")?.trim() ?? "";
  const retryMs = /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - now;
  const maxAge = response.headers.get("cache-control")?.match(/(?:^|,)\s*max-age=(\d+)/i)?.[1];
  const ageMs = Number(maxAge) * 1000;
  const limited = [403, 429, 567].includes(response.status);
  const backoff = limited && !(retryMs > 0) ? COOLDOWN_MS : 0;
  return Math.max(POLL_MS, backoff, Number.isFinite(ageMs) ? ageMs : 0, Number.isFinite(retryMs) ? retryMs : 0);
}

async function readBody(response: Response): Promise<unknown> {
  if (!response.body) throw new Error("Missing AIHOT response body");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > MAX_BODY_BYTES) throw new Error("AIHOT response exceeded the size limit");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export async function syncFeed(file: string, options: SyncOptions = {}): Promise<SyncResult> {
  const now = options.now ?? Date.now();
  const previous = await readState(file);
  if (now < previous.nextCheck) return { status: "waiting", count: previous.items.length };

  // Persist the earliest retry before starting I/O, including when the worker restarts mid-request.
  const checking = { ...previous, nextCheck: now + POLL_MS };
  await writeState(file, checking);
  const response = await (options.request ?? fetch)(FEED_URL, {
    headers: { Accept: "application/json", ...(previous.etag ? { "If-None-Match": previous.etag } : {}) },
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  const receivedAt = options.now ?? Date.now();
  const nextCheck = receivedAt + cooldown(response, receivedAt);
  if (nextCheck !== checking.nextCheck) await writeState(file, { ...checking, nextCheck });

  const unchanged = response.status === 304 && previous.etag !== null && previous.validatedAt !== null;
  if (!unchanged && response.status !== 200) {
    await response.body?.cancel();
    throw new Error(`AIHOT feed HTTP ${response.status}`);
  }
  const items = unchanged ? previous.items : readOriginEntries(await readBody(response));
  const etag = unchanged ? response.headers.get("etag") ?? previous.etag : response.headers.get("etag");
  await writeState(file, { items, nextCheck, etag, validatedAt: receivedAt });
  return { status: unchanged ? "unchanged" : "updated", count: items.length };
}
