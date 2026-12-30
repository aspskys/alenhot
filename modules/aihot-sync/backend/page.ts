import { createHash } from "node:crypto";
import type { FeedEntry } from "./feed.ts";
import type { readPublishedFeed } from "./publication.ts";

const css = `
:root{color-scheme:light dark;--bg:#f8f7f2;--ink:#191d24;--muted:#545e68;--line:#d9d9d0;--accent:#1752a1}
@media(prefers-color-scheme:dark){:root{--bg:#171b22;--ink:#f3f1ea;--muted:#b1bac5;--line:#434b56;--accent:#a0c7fb}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.65 "PingFang SC","Microsoft YaHei",system-ui,sans-serif}
a{color:var(--accent);text-underline-offset:.21em}
a:hover{text-decoration-thickness:2px}
a:focus-visible{outline:2px solid var(--accent);outline-offset:4px}
.frame{width:min(100% - 2.5rem,62rem);margin-inline:auto}
.bar{border-bottom:1px solid var(--line);padding-block:1.1rem}
.bar a{display:inline-flex;align-items:center;gap:.5rem;font-weight:750;text-decoration:none}
.bar img{display:block}
main{padding-block:clamp(2rem,7vw,4.25rem) 4rem}
.intro{padding-bottom:1.8rem;border-bottom:2px solid var(--ink)}
h1{font-size:clamp(2.4rem,8vw,4.5rem);line-height:1.08;letter-spacing:-.05em;margin:0 0 .7rem}
p{margin:.55rem 0 0}
.meta,.description,time,.links{color:var(--muted);font-size:.9rem}
article{display:grid;grid-template-columns:10rem minmax(0,1fr);gap:1.2rem;padding:1.4rem 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
.source,article time{display:block}
.source{font-weight:650}
h2{font-size:clamp(1.12rem,3vw,1.42rem);line-height:1.4;margin:0}
h2 a{color:inherit;text-decoration:none}
h2 a:hover{text-decoration:underline}
.links{display:flex;flex-wrap:wrap;column-gap:1rem;margin-top:.65rem}
.status{padding-top:1.25rem}
@media(max-width:38rem){article{grid-template-columns:1fr;gap:.45rem}.meta{display:flex;gap:.65rem;align-items:baseline;flex-wrap:wrap}}
`;

const styleHash = createHash("sha256").update(css).digest("base64");
export const pageCsp = `default-src 'none'; img-src 'self'; style-src 'sha256-${styleHash}'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`;

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (value: string) => value.replace(/[&<>"']/g, (char) => entities[char]!);
const localTime = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function timeTag(value: string): string {
  return `<time datetime="${escape(value)}">${localTime.format(new Date(value))}</time>`;
}

function renderEntry(item: FeedEntry): string {
  const aihot = escape(item.aihotUrl);
  const original = item.originalUrl ? escape(item.originalUrl) : null;
  const attribution = item.attribution && item.attribution.name !== "AIHOT"
    ? `<a href="${escape(item.attribution.url)}">${escape(item.attribution.name)}</a>` : "";
  return `<article>
    <div class="meta"><span class="source">${escape(item.sourceName)}</span>${timeTag(item.time)}</div>
    <div><h2><a href="${original ?? aihot}">${escape(item.title)}</a></h2>
    ${item.summary ? `<p>${escape(item.summary)}</p>` : ""}
    <div class="links">${original ? `<a href="${original}">原文</a>` : ""}<a href="${aihot}">AIHOT</a>${attribution}</div></div>
  </article>`;
}

type PageFeed = Awaited<ReturnType<typeof readPublishedFeed>>;

export function renderUpdates(feed: PageFeed, enabled = true): string {
  const status = feed ? `${feed.items.length} 条 · 最近同步 ${timeTag(new Date(feed.validatedAt).toISOString())}（北京时间）`
    : enabled ? "同步暂不可用，请稍后刷新。" : "同步尚未开启。";
  return `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, noarchive"><title>AIHOT 动态 · AlenHot</title>
<link rel="icon" href="/logo.svg?v=1.2" type="image/svg+xml">
<style>${css}</style></head>
<body><header class="bar"><nav class="frame"><a href="/" aria-label="返回 AlenHot">← <picture>
<source media="(prefers-color-scheme: dark)" srcset="/wordmark-dark.svg">
<img src="/wordmark.svg" width="129" height="32" alt="AlenHot">
</picture></a></nav></header>
<main class="frame"><header class="intro"><h1>AIHOT 动态</h1>
<p class="description">来自 <a href="https://aihot.news/">AIHOT</a> 的近 7 天动态，展示最新 100 条。</p>
<p class="meta">${status}</p></header>
${feed?.items.length ? feed.items.map(renderEntry).join("\n") : feed ? '<p class="status">暂无动态。</p>' : ""}
</main></body></html>`;
}
