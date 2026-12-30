import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { readPublishedFeed } from "../backend/publication.ts";
import { syncFeed } from "../backend/sync.ts";

const start = Date.parse("2026-12-30T02:00:00Z");
const minute = 60_000;
const publisher = "https://publisher.invalid";

async function feedFile(t: TestContext): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "aihot-sync-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return join(dir, "aihot.json");
}

function story(id = "first") {
  return {
    id,
    title: `News ${id}`,
    summary: "A short summary.",
    source: { name: "Publisher" },
    links: { aihot: `https://aihot.news/i/${id}`, original: `${publisher}/${id}` },
    publishedAt: "2026-12-30T01:00:00Z",
    discoveredAt: "2026-12-30T01:05:00Z",
    attribution: { name: "Reporter", url: `${publisher}/reporter` },
  };
}

function itemsResponse(items: unknown[], headers?: ResponseInit["headers"]): Response {
  return Response.json({ items }, { headers });
}

test("stores only displayed fields and replaces the feed when an item disappears", async (t) => {
  const file = await feedFile(t);
  const request: typeof fetch = async (input) => {
    const url = new URL(String(input));
    assert.equal(url.origin + url.pathname, "https://aihot.news/api/v1/items");
    assert.equal(url.searchParams.get("mode"), "all");
    assert.equal(url.searchParams.get("window"), "7d");
    assert.equal(url.searchParams.get("limit"), "100");
    return itemsResponse([{ ...story(), body: "Private to the upstream response." }, story("second")]);
  };
  assert.deepEqual(await syncFeed(file, { now: start, request }), { status: "updated", count: 2 });
  const items = (await readPublishedFeed(file, start))?.items;
  assert.ok(items);
  assert.equal(items.length, 2);
  assert.equal(items[0].title, "News first");
  assert.equal(items[0].summary, "A short summary.");
  assert.equal(items[0].sourceName, "Publisher");
  assert.equal(items[0].originalUrl, `${publisher}/first`);
  assert.deepEqual(items[0].attribution, story().attribution);
  assert.equal("body" in items[0], false);

  await syncFeed(file, { now: start + 3 * minute, request: async () => itemsResponse([story("second")]) });
  assert.deepEqual((await readPublishedFeed(file, start + 3 * minute))?.items.map((item) => item.title), ["News second"]);
});

test("honors upstream max-age and revalidates an unchanged snapshot with its ETag", async (t) => {
  const file = await feedFile(t);
  await syncFeed(file, {
    now: start,
    request: async () => itemsResponse([story()], { "cache-control": "public, max-age=600", etag: '"saved"' }),
  });
  assert.equal((await syncFeed(file, {
    now: start + 5 * minute,
    request: async () => assert.fail("cache has not expired"),
  })).status, "waiting");

  const refresh = start + 12 * minute;
  assert.deepEqual(await syncFeed(file, {
    now: refresh,
    request: async (_input, init) => {
      assert.equal(new Headers(init?.headers).get("if-none-match"), '"saved"');
      return new Response(null, { status: 304 });
    },
  }), { status: "unchanged", count: 1 });
  assert.equal((await readPublishedFeed(file, start + 16 * minute))?.items.length, 1);
  assert.equal(await readPublishedFeed(file, refresh + 16 * minute), null);
});

test("persists Retry-After and keeps the last successful snapshot until it expires", async (t) => {
  const file = await feedFile(t);
  await syncFeed(file, { now: start, request: async () => itemsResponse([story()]) });
  const limited = start + 3 * minute;
  await assert.rejects(syncFeed(file, {
    now: limited,
    request: async () => new Response(null, { status: 429, headers: { "retry-after": "7200" } }),
  }));
  assert.equal((await readPublishedFeed(file, limited))?.items.length, 1);
  assert.equal(await readPublishedFeed(file, limited + 16 * minute), null);
  assert.equal((await syncFeed(file, {
    now: limited + 119 * minute,
    request: async () => assert.fail("Retry-After has not elapsed"),
  })).status, "waiting");
  assert.equal((await syncFeed(file, {
    now: limited + 121 * minute,
    request: async () => itemsResponse([story("third")]),
  })).status, "updated");
});

test("invalid feed data and unsafe links leave the published snapshot intact", async (t) => {
  const file = await feedFile(t);
  await syncFeed(file, { now: start, request: async () => itemsResponse([story()]) });
  const unsafe = story("unsafe");
  const invalidResponses = [
    () => Response.json({ error: "API response changed" }),
    () => itemsResponse([{ ...unsafe, links: { ...unsafe.links, original: "javascript:alert(1)" } }]),
    () => itemsResponse([{ ...unsafe, links: { ...unsafe.links, aihot: "https://aihot.news.invalid/i/unsafe" } }]),
  ];
  for (const [index, response] of invalidResponses.entries()) {
    const now = start + (index + 1) * 4 * minute;
    await assert.rejects(syncFeed(file, { now, request: async () => response() }));
    assert.deepEqual((await readPublishedFeed(file, now))?.items.map((item) => item.title), ["News first"]);
  }
});
