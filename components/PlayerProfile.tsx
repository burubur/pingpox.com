"use client";

import Link from "next/link";
import { useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { genderLabel, type Player, type PlayerMatch } from "@/lib/player";
import type { MessageKey } from "@/lib/i18n";
import { useI18n } from "./I18nProvider";

const TABS = [
  { id: "hasil", label: "player.tabRecent" },
  { id: "riwayat", label: "player.tabHistory" },
] as const satisfies readonly { id: string; label: MessageKey }[];

type TabId = (typeof TABS)[number]["id"];

function Stat({ label, value }: { label: string; value: number | null }) {
  const { lang } = useI18n();
  return (
    <div className="player-stat">
      <b>{value === null ? "—" : value.toLocaleString(lang)}</b>
      <span>{label}</span>
    </div>
  );
}

function MatchList({ rows, empty }: { rows: PlayerMatch[]; empty: string }) {
  const { t } = useI18n();
  if (rows.length === 0) {
    return (
      <div className="empty-state">
        <h3>{empty}</h3>
      </div>
    );
  }
  return (
    <ul className="player-matches">
      {rows.map((row, index) => (
        <li key={`${row.tournament}-${row.when ?? ""}-${index}`}>
          <strong>{row.tournament}</strong>
          <span>{[row.when, row.outcome].filter(Boolean).join(" · ") || t("player.resultNa")}</span>
        </li>
      ))}
    </ul>
  );
}

export function PlayerProfile({ player }: { player: Player }) {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<TabId>("hasil");
  const meta = [genderLabel(player.gender, lang), player.province, player.category].filter(Boolean);

  const onTabKey = (e: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (e.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    else return;
    e.preventDefault();
    const id = TABS[next].id;
    setTab(id);
    const el = document.getElementById(`tab-${id}`);
    if (el instanceof HTMLButtonElement) el.focus();
  };

  return (
    <>
      <div className="backbar">
        <div className="wrap">
          <Link href="/pemain">{t("player.back")}</Link>
        </div>
      </div>
      <header className="hero player-hero">
        <div className="band">
          <p className="lbl">{t("player.kicker")}</p>
          <h1>{player.name}</h1>
          <p className="player-meta">{meta.length ? meta.join(" · ") : t("player.metaNa")}</p>
          <div className="player-stats" aria-label={t("player.stats")}>
            <Stat label={t("player.rank")} value={player.rank} />
            <Stat label={t("player.matches")} value={player.matches} />
            <Stat label={t("player.wins")} value={player.wins} />
          </div>
        </div>
      </header>
      <div className="tabs">
        <div className="wrap" role="tablist" aria-label={t("player.data")}>
          {TABS.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-controls={item.id}
              tabIndex={tab === item.id ? 0 : -1}
              className={tab === item.id ? "on" : undefined}
              onClick={() => setTab(item.id)}
              onKeyDown={(e) => onTabKey(e, index)}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
      </div>
      <main className="wrap detail-end">
        <div
          id="hasil"
          role="tabpanel"
          aria-labelledby="tab-hasil"
          hidden={tab !== "hasil"}
        >
          <MatchList rows={player.results} empty={t("player.noRecent")} />
        </div>
        <div
          id="riwayat"
          role="tabpanel"
          aria-labelledby="tab-riwayat"
          hidden={tab !== "riwayat"}
        >
          <MatchList rows={player.history} empty={t("player.noHistory")} />
        </div>
      </main>
    </>
  );
}
