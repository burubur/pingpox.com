"use client";

import { useEffect, useRef, useState } from "react";
import { fmtRange, placeLine, SITE_NAME, type Tournament } from "@/lib/tournament";
import { useI18n, T } from "./I18nProvider";

const W = 1080;
const H = 1350;
const MAX_CATEGORIES = 6;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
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

function draw(canvas: HTMLCanvasElement, t: Tournament, labels: Labels, lang: "id" | "en") {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const font = (px: number, weight = 800) => `${weight} ${px}px "Arial Narrow", Arial, sans-serif`;

  ctx.fillStyle = "#0b0c10";
  ctx.fillRect(0, 0, W, H);
  const bar = ctx.createLinearGradient(0, 0, W, 0);
  bar.addColorStop(0, "#ff8a00");
  bar.addColorStop(0.55, "#ff3d2e");
  bar.addColorStop(1, "#e0102f");
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, W, 24);
  ctx.fillRect(0, H - 24, W, 24);

  ctx.textBaseline = "top";
  ctx.fillStyle = "#ff8a00";
  ctx.font = font(44);
  ctx.fillText(labels.kicker.toUpperCase(), 80, 90);

  ctx.fillStyle = "#ffffff";
  ctx.font = font(96);
  let y = 170;
  for (const l of wrap(ctx, t.name.toUpperCase(), W - 160).slice(0, 5)) {
    ctx.fillText(l, 80, y);
    y += 104;
  }

  y += 30;
  ctx.fillStyle = bar;
  ctx.fillRect(80, y, 160, 10);
  y += 50;

  const rows: string[] = [fmtRange(t.start, t.end, lang)];
  const place = placeLine(t);
  if (place) rows.push(place);
  if (t.venue) rows.push(t.venue);
  ctx.font = font(52, 700);
  ctx.fillStyle = "#ffffff";
  for (const r of rows) {
    for (const l of wrap(ctx, r, W - 160).slice(0, 2)) {
      ctx.fillText(l, 80, y);
      y += 64;
    }
    y += 8;
  }

  if (t.categories.length) {
    y += 20;
    ctx.fillStyle = "#ff8a00";
    ctx.font = font(36);
    ctx.fillText(labels.categories.toUpperCase(), 80, y);
    y += 56;
    ctx.fillStyle = "#e4e6ec";
    ctx.font = font(44, 600);
    for (const c of t.categories.slice(0, MAX_CATEGORIES)) {
      ctx.fillText(`•  ${wrap(ctx, c, W - 220)[0]}`, 80, y);
      y += 56;
    }
    if (t.categories.length > MAX_CATEGORIES) ctx.fillText(labels.more, 80, y);
  }

  const facts: string[] = [];
  if (t.fee) facts.push(`${labels.fee}: ${t.fee}`);
  if (t.deadlineText) facts.push(`${labels.deadline}: ${t.deadline ? fmtRange(t.deadline, null, lang) : t.deadlineText}`);
  if (t.unconfirmed) facts.push(labels.unconfirmed);
  ctx.font = font(38, 700);
  let fy = H - 170 - facts.length * 52;
  ctx.fillStyle = "#ffb199";
  for (const f of facts) {
    ctx.fillText(f, 80, fy);
    fy += 52;
  }

  ctx.fillStyle = "#ffffff";
  ctx.font = font(56);
  ctx.fillText(`${SITE_NAME.toUpperCase()}.COM`, 80, H - 130);
  ctx.fillStyle = "#9aa1af";
  ctx.font = font(30, 600);
  ctx.fillText(labels.footer, 80, H - 70);
}

type Labels = {
  kicker: string;
  categories: string;
  more: string;
  fee: string;
  deadline: string;
  unconfirmed: string;
  footer: string;
};

export default function PosterMaker({ tournaments }: { tournaments: Tournament[] }) {
  const { t: tr, lang } = useI18n();
  const [id, setId] = useState(tournaments[0]?.id ?? "");
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const current = tournaments.find((x) => x.id === id) ?? null;

  const labels: Labels = {
    kicker: tr("poster.kicker"),
    categories: tr("poster.categories"),
    more: tr("poster.more"),
    fee: tr("poster.fee"),
    deadline: tr("poster.deadline"),
    unconfirmed: tr("common.unconfirmed"),
    footer: tr("poster.footer"),
  };

  useEffect(() => {
    if (canvasRef.current && current) draw(canvasRef.current, current, labels, lang);
    // labels is derived from lang, so lang and current cover every input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, lang]);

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
    fmtRange(current.start, current.end, lang),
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
    a.download = `poster-${current.id}.png`;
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
          <div className="poster-actions">
            <button type="button" className="btn btn-hot" onClick={download}><T k="poster.download" /></button>
            <button type="button" className="btn poster-copy" onClick={copy}>
              {copied ? <T k="poster.copied" /> : <T k="poster.copy" />}
            </button>
          </div>
        </div>
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className="poster-canvas"
          role="img"
          aria-label={tr("poster.alt", { name: current.name })}
        />
        <pre className="poster-caption">{caption}</pre>
        <p className="hub-where"><T k="poster.note" /></p>
      </main>
    </div>
  );
}
