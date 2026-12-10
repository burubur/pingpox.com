"use client";

import { useEffect, useRef, useState } from "react";
import { fmtRange, placeLine, SITE_NAME, type Tournament } from "@/lib/tournament";
import { useI18n, T } from "./I18nProvider";

const W = 1080;
const PAD_X = 80;
const CONTENT_W = W - PAD_X * 2;
const TITLE_START_Y = 170;
const FACT_LH = 52;
const TITLE_MAX_PX = 96;
const TITLE_MIN_PX = 56;
const TITLE_MAX_LINES = 5;
const SCHEDULE_LH = 64;
const CAT_LH = 56;
const ACCENT_H = 90;
const CAT_HEAD_H = 76;
const MAX_CATEGORIES = 6;
const GAP_ABOVE_FOOTER = 40;

/**
 * Social-media sizes, all 1080px wide. The layout is anchored to the top (title) and to the
 * bottom (fee/deadline facts, site name, footer), so only the free space in the middle changes.
 * - portrait 4:5: Instagram / Facebook feed (the original poster)
 * - square 1:1: feed post
 * - story 9:16: Instagram / Facebook / TikTok story
 */
export type PosterFormat = "portrait" | "square" | "story";
export const POSTER_FORMATS: Record<PosterFormat, { w: number; h: number; slug: string }> = {
  portrait: { w: W, h: 1350, slug: "4x5" },
  square: { w: W, h: 1080, slug: "1x1" },
  story: { w: W, h: 1920, slug: "9x16" },
};
const FORMAT_ORDER: PosterFormat[] = ["portrait", "square", "story"];

function font(px: number, weight = 800) {
  return `${weight} ${px}px "Arial Narrow", Arial, sans-serif`;
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ell = "…";
  if (ctx.measureText(ell).width > maxWidth) return "";
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(text.slice(0, mid) + ell).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? text.slice(0, lo) + ell : ell;
}

/** Mark a line as cut even when the line itself still fits the column. */
function ellipsizeCut(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  return ellipsize(ctx, `${text}…`, maxWidth);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let line = "";

  const splitToken = (word: string): string[] => {
    const chunks: string[] = [];
    let chunk = "";
    for (const ch of word) {
      const next = chunk + ch;
      if (chunk && ctx.measureText(next).width > maxWidth) {
        chunks.push(chunk);
        chunk = ch;
      } else {
        chunk = next;
      }
    }
    if (chunk) chunks.push(chunk);
    return chunks;
  };

  for (const word of words) {
    if (ctx.measureText(word).width > maxWidth) {
      if (line) {
        lines.push(line);
        line = "";
      }
      const parts = splitToken(word);
      for (let i = 0; i < parts.length - 1; i++) lines.push(parts[i]);
      line = parts[parts.length - 1] ?? "";
      continue;
    }
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function fitLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  if (maxLines <= 0) return [];
  const lines = wrap(ctx, text, maxWidth);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  // Content was dropped, so the last visible line must show an ellipsis even if that line itself fits.
  kept[maxLines - 1] = ellipsizeCut(ctx, kept[maxLines - 1], maxWidth);
  return kept;
}

type CatLine = { text: string; x: number };

function fitCategories(
  ctx: CanvasRenderingContext2D,
  categories: string[],
  maxLines: number,
): { lines: CatLine[]; hidden: number } {
  if (maxLines <= 0 || !categories.length) return { lines: [], hidden: categories.length };

  const bullet = "•  ";
  const bulletW = ctx.measureText(bullet).width;
  const contW = Math.max(1, CONTENT_W - bulletW);
  const considered = categories.slice(0, MAX_CATEGORIES);
  const alwaysHidden = categories.length - considered.length;
  const groups: CatLine[][] = considered.map((c) => {
    const wrapped = wrap(ctx, c, contW);
    return wrapped.map((l, i) => ({
      text: i === 0 ? `${bullet}${l}` : l,
      x: i === 0 ? PAD_X : PAD_X + bulletW,
    }));
  });
  const hiddenFrom = (index: number) => alwaysHidden + (groups.length - index);

  const lines: CatLine[] = [];
  let used = 0;
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    const restAfter = hiddenFrom(i + 1);
    const reserveMore = restAfter > 0 ? 1 : 0;
    if (used + group.length + reserveMore <= maxLines) {
      lines.push(...group);
      used += group.length;
      continue;
    }
    const room = maxLines - used - reserveMore;
    if (room > 0) {
      const partial = group.slice(0, room).map((l) => ({ ...l }));
      if (partial.length < group.length) {
        const last = partial[partial.length - 1];
        const maxW = last.x === PAD_X ? CONTENT_W : contW;
        last.text = ellipsizeCut(ctx, last.text, maxW);
      }
      lines.push(...partial);
      return { lines, hidden: restAfter };
    }
    return { lines, hidden: hiddenFrom(i) };
  }
  return { lines, hidden: alwaysHidden };
}

type Labels = {
  kicker: string;
  categories: string;
  more: (n: number) => string;
  fee: string;
  deadline: string;
  unconfirmed: string;
  footer: string;
};

function draw(canvas: HTMLCanvasElement, t: Tournament, labels: Labels, lang: "id" | "en", format: PosterFormat) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const H = POSTER_FORMATS[format].h;
  // Stories: keep text out of the top/bottom bands the Instagram, Facebook and TikTok UI covers
  // (about 250px of 1920). Feed and square posts have no such overlay.
  const safeTop = format === "story" ? 160 : 0;
  const safeBottom = format === "story" ? 200 : 0;
  const kickerY = 90 + safeTop;
  const titleStartY = TITLE_START_Y + safeTop;
  const SITE_Y = H - 130 - safeBottom;
  const FOOTER_Y = H - 70 - safeBottom;
  const FACTS_END_Y = H - 170 - safeBottom;

  ctx.fillStyle = "#0b0c10";
  ctx.fillRect(0, 0, W, H);
  const bar = ctx.createLinearGradient(0, 0, W, 0);
  bar.addColorStop(0, "#ff8a00");
  bar.addColorStop(0.55, "#ff3d2e");
  bar.addColorStop(1, "#e0102f");
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, W, 24);
  ctx.fillRect(0, H - 24, W, 24);

  const facts: string[] = [];
  if (t.fee) facts.push(`${labels.fee}: ${t.fee}`);
  if (t.deadlineText) facts.push(`${labels.deadline}: ${t.deadline ? fmtRange(t.deadline, null, lang) : t.deadlineText}`);
  if (t.unconfirmed) facts.push(labels.unconfirmed);

  const footerTop = facts.length ? FACTS_END_Y - facts.length * FACT_LH : SITE_Y;
  const contentMaxY = footerTop - GAP_ABOVE_FOOTER;
  const available = contentMaxY - titleStartY;

  const schedule: string[] = [];
  if (t.start) schedule.push(fmtRange(t.start, t.end, lang));
  const place = placeLine(t);
  if (place) schedule.push(place);
  if (t.venue) schedule.push(t.venue);

  const measureTitle = (px: number, maxLines: number) => {
    ctx.font = font(px);
    return { lines: fitLines(ctx, t.name.toUpperCase(), CONTENT_W, maxLines), lh: Math.round((px * 104) / 96), px };
  };
  const measureSchedule = (maxPerRow: number) => {
    ctx.font = font(52, 700);
    return schedule.map((row) => fitLines(ctx, row, CONTENT_W, maxPerRow));
  };
  const scheduleH = (rows: string[][]) => rows.reduce((sum, row) => sum + row.length * SCHEDULE_LH + 8, 0);
  const upperH = (titleH: number, sched: string[][], catBody: number, hasCatHead: boolean) =>
    titleH + ACCENT_H + scheduleH(sched) + (hasCatHead ? CAT_HEAD_H + catBody * CAT_LH : 0);

  let title = measureTitle(TITLE_MIN_PX, 1);
  let schedRows = measureSchedule(1);
  let cats: { lines: CatLine[]; hidden: number } = { lines: [], hidden: t.categories.length };
  let showCatHead = false;

  // Prefer a complete title (shrink the font before dropping title lines), then
  // every category, then more of them, then a larger title.
  let bestKey: number[] | null = null;
  const better = (key: number[]) => {
    if (!bestKey) return true;
    for (let i = 0; i < key.length; i++) {
      if (key[i] !== bestKey[i]) return key[i] > bestKey[i];
    }
    return false;
  };

  const consider = (nextTitle: ReturnType<typeof measureTitle>, titleComplete: boolean) => {
    for (let maxPerRow = 2; maxPerRow >= 1; maxPerRow--) {
      const nextSched = measureSchedule(maxPerRow);
      const used = nextTitle.lines.length * nextTitle.lh + ACCENT_H + scheduleH(nextSched);
      if (used > available) continue;
      const leftover = available - used;
      let nextCats: { lines: CatLine[]; hidden: number } = { lines: [], hidden: t.categories.length };
      let nextHead = false;
      if (t.categories.length && leftover >= CAT_HEAD_H + CAT_LH) {
        ctx.font = font(44, 600);
        nextCats = fitCategories(ctx, t.categories, Math.floor((leftover - CAT_HEAD_H) / CAT_LH));
        nextHead = true;
      }
      const catBody = nextCats.lines.length + (nextCats.hidden ? 1 : 0);
      if (upperH(nextTitle.lines.length * nextTitle.lh, nextSched, catBody, nextHead) > available) continue;
      const key = [
        titleComplete ? 1 : 0,
        nextCats.hidden === 0 ? 1 : 0,
        t.categories.length - nextCats.hidden,
        nextCats.lines.length,
        nextTitle.px,
        nextTitle.lines.length,
        maxPerRow,
      ];
      if (better(key)) {
        bestKey = key;
        title = nextTitle;
        schedRows = nextSched;
        cats = nextCats;
        showCatHead = nextHead;
      }
    }
  };

  for (let px = TITLE_MAX_PX; px >= TITLE_MIN_PX; px -= 4) {
    ctx.font = font(px);
    const natural = wrap(ctx, t.name.toUpperCase(), CONTENT_W).length;
    const nextTitle = measureTitle(px, TITLE_MAX_LINES);
    consider(nextTitle, natural <= TITLE_MAX_LINES);
  }
  if (!bestKey) {
    for (let maxTitle = TITLE_MAX_LINES - 1; maxTitle >= 1; maxTitle--) {
      consider(measureTitle(TITLE_MIN_PX, maxTitle), false);
    }
  }

  ctx.textBaseline = "top";
  ctx.fillStyle = "#ff8a00";
  ctx.font = font(44);
  ctx.fillText(ellipsize(ctx, labels.kicker.toUpperCase(), CONTENT_W), PAD_X, kickerY);

  let y = titleStartY;
  ctx.fillStyle = "#ffffff";
  ctx.font = font(title.px);
  for (const l of title.lines) {
    ctx.fillText(l, PAD_X, y);
    y += title.lh;
  }

  y += 30;
  ctx.fillStyle = bar;
  ctx.fillRect(PAD_X, y, 160, 10);
  y += 50;

  ctx.font = font(52, 700);
  ctx.fillStyle = "#ffffff";
  for (const row of schedRows) {
    for (const l of row) {
      ctx.fillText(l, PAD_X, y);
      y += SCHEDULE_LH;
    }
    y += 8;
  }

  if (showCatHead) {
    y += 20;
    ctx.fillStyle = "#ff8a00";
    ctx.font = font(36);
    ctx.fillText(ellipsize(ctx, labels.categories.toUpperCase(), CONTENT_W), PAD_X, y);
    y += 56;
    ctx.fillStyle = "#e4e6ec";
    ctx.font = font(44, 600);
    for (const line of cats.lines) {
      ctx.fillText(line.text, line.x, y);
      y += CAT_LH;
    }
    if (cats.hidden) {
      ctx.fillText(ellipsize(ctx, labels.more(cats.hidden), CONTENT_W), PAD_X, y);
    }
  }

  ctx.font = font(38, 700);
  let fy = FACTS_END_Y - facts.length * FACT_LH;
  ctx.fillStyle = "#ffb199";
  for (const f of facts) {
    ctx.fillText(ellipsize(ctx, f, CONTENT_W), PAD_X, fy);
    fy += FACT_LH;
  }

  ctx.fillStyle = "#ffffff";
  ctx.font = font(56);
  ctx.fillText(ellipsize(ctx, `${SITE_NAME.toUpperCase()}.COM`, CONTENT_W), PAD_X, SITE_Y);
  ctx.fillStyle = "#9aa1af";
  ctx.font = font(30, 600);
  ctx.fillText(ellipsize(ctx, labels.footer, CONTENT_W), PAD_X, FOOTER_Y);
}

export default function PosterMaker({ tournaments }: { tournaments: Tournament[] }) {
  const { t: tr, lang } = useI18n();
  const [id, setId] = useState(tournaments[0]?.id ?? "");
  const [copied, setCopied] = useState(false);
  const [format, setFormat] = useState<PosterFormat>("portrait");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const current = tournaments.find((x) => x.id === id) ?? null;

  const labels: Labels = {
    kicker: tr("poster.kicker"),
    categories: tr("poster.categories"),
    more: (n) => tr("poster.more", { n }),
    fee: tr("poster.fee"),
    deadline: tr("poster.deadline"),
    unconfirmed: tr("common.unconfirmed"),
    footer: tr("poster.footer"),
  };

  useEffect(() => {
    let cancelled = false;
    const paint = () => {
      if (!cancelled && canvasRef.current && current) draw(canvasRef.current, current, labels, lang, format);
    };
    const fonts = document.fonts?.ready;
    if (fonts) fonts.then(paint, paint);
    else paint();
    return () => {
      cancelled = true;
    };
    // labels is derived from lang, so lang and current cover every input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, lang, format]);

  if (!current) {
    return (
      <div className="hub" id="poster">
        <div className="hub-head">
          <div className="wrap hub-head-row">
            <div>
              <p className="lbl"><T k="poster.kicker" /></p>
              <h1 className="page-title"><T k="poster.title" /></h1>
            </div>
          </div>
        </div>
        <main className="wrap hub-main">
          <div className="empty-state">
            <div className="big" aria-hidden="true">🏓</div>
            <h3><T k="poster.emptyTitle" /></h3>
            <p><T k="poster.emptyText" /></p>
          </div>
        </main>
      </div>
    );
  }

  const caption = [
    current.name,
    current.start ? fmtRange(current.start, current.end, lang) : null,
    placeLine(current),
    current.venue,
    current.categories.length ? current.categories.join(", ") : null,
    current.unconfirmed ? tr("common.unconfirmed") : null,
    `${SITE_NAME.toLowerCase()}.com/turnamen/${encodeURIComponent(current.id)}`,
  ]
    .filter(Boolean)
    .join("\n");

  const download = () => {
    const c = canvasRef.current;
    if (!c) return;
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `poster-${current.id}-${POSTER_FORMATS[format].slug}.png`;
    a.click();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="hub" id="poster">
      <div className="hub-head">
        <div className="wrap hub-head-row">
          <div>
            <p className="lbl"><T k="poster.kicker" /></p>
            <h1 className="page-title"><T k="poster.title" /></h1>
          </div>
        </div>
      </div>
      <main className="wrap hub-main poster-main">
        <div className="filters poster-controls">
          <label>
            <span className="lbl"><T k="poster.pick" /></span>
            <select value={id} onChange={(e) => setId(e.target.value)}>
              {tournaments.map((x) => (
                <option key={x.id} value={x.id}>{x.name}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="lbl"><T k="poster.format" /></span>
            <select value={format} onChange={(e) => setFormat(e.target.value as PosterFormat)}>
              {FORMAT_ORDER.map((f) => (
                <option key={f} value={f}>{tr(`poster.format.${f}`)}</option>
              ))}
            </select>
          </label>
          <div className="poster-actions">
            <button type="button" className="btn btn-hot" onClick={download}><T k="poster.download" /></button>
            <button type="button" className="btn poster-copy" onClick={copy}>
              {copied ? <T k="poster.copied" /> : <T k="poster.copy" />}
            </button>
          </div>
        </div>
        <canvas
          ref={canvasRef}
          width={POSTER_FORMATS[format].w}
          height={POSTER_FORMATS[format].h}
          className="poster-canvas"
          style={{ aspectRatio: `${POSTER_FORMATS[format].w} / ${POSTER_FORMATS[format].h}` }}
          role="img"
          aria-label={tr("poster.alt", { name: current.name })}
        />
        <pre className="poster-caption">{caption}</pre>
        <p className="hub-where"><T k="poster.note" /></p>
      </main>
    </div>
  );
}
