"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { genderLabel, type Player, type PlayerGender } from "@/lib/player";
import type { MessageKey } from "@/lib/i18n";
import { useI18n } from "./I18nProvider";

type GenderFilter = "" | PlayerGender;

const GENDER_OPTIONS: { value: GenderFilter; label: MessageKey }[] = [
  { value: "", label: "players.genderAll" },
  { value: "putra", label: "players.male" },
  { value: "putri", label: "players.female" },
];

function sortId(values: Set<string>) {
  return Array.from(values).sort((a, b) => a.localeCompare(b, "id"));
}

export function PlayerDirectory({ players }: { players: Player[] }) {
  const { t, lang } = useI18n();
  const [q, setQ] = useState("");
  const [gender, setGender] = useState<GenderFilter>("");
  const [province, setProvince] = useState("");
  const [category, setCategory] = useState("");

  const options = useMemo(
    () => ({
      provinces: sortId(new Set(players.map((player) => player.province).filter((value): value is string => !!value))),
      categories: sortId(new Set(players.map((player) => player.category).filter((value): value is string => !!value))),
    }),
    [players],
  );

  const query = q.trim().toLowerCase();
  const rows = players.filter((player) => {
    if (gender && player.gender !== gender) return false;
    if (province && player.province !== province) return false;
    if (category && player.category !== category) return false;
    if (!query) return true;
    const haystack = [player.name, player.province, player.category, genderLabel(player.gender, lang)]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });

  const filtered = query !== "" || gender !== "" || province !== "" || category !== "";
  const noSource = players.length === 0;

  return (
    <div className="hub" id="pemain">
      <div className="hub-head">
        <div className="wrap hub-head-row">
          <div>
            <p className="lbl">{t("players.kicker")}</p>
            <h1 className="page-title">{t("players.title")}</h1>
          </div>
          <p className="hub-count">{noSource ? t("common.noData") : t("players.count", { n: rows.length })}</p>
        </div>
      </div>
      <div className="hub-tools">
        <div className="wrap hub-tools-row">
          <label className="search">
            <span className="sr">{t("players.search")}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4-4" />
            </svg>
            <input
              type="search"
              placeholder={t("players.searchPlaceholder")}
              autoComplete="off"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <section className="filters player-filters" aria-label={t("players.filters")}>
            <div className="f">
              <label className="lbl" htmlFor="f-gender">{t("players.gender")}</label>
              <select id="f-gender" value={gender} onChange={(e) => setGender(e.target.value as GenderFilter)}>
                {GENDER_OPTIONS.map((option) => (
                  <option key={option.value || "all"} value={option.value}>
                    {t(option.label)}
                  </option>
                ))}
              </select>
            </div>
            <div className="f">
              <label className="lbl" htmlFor="f-province">{t("players.province")}</label>
              <select id="f-province" value={province} onChange={(e) => setProvince(e.target.value)}>
                <option value="">{t("players.provinceAll")}</option>
                {options.provinces.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
            <div className="f">
              <label className="lbl" htmlFor="f-category">{t("players.category")}</label>
              <select id="f-category" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">{t("players.categoryAll")}</option>
                {options.categories.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
          </section>
        </div>
      </div>
      <main className="wrap hub-main">
        {rows.length === 0 ? (
          <div className="empty-state">
            <div className="big" aria-hidden="true">🏓</div>
            <h2>{noSource || !filtered ? t("players.soonTitle") : t("players.noMatchTitle")}</h2>
            <p>
              {noSource ? t("players.soonText") : t("players.noMatchText")}
            </p>
          </div>
        ) : (
          <ul className="player-grid">
            {rows.map((player) => (
              <li key={player.id}>
                <Link className="player-card" href={`/pemain/${encodeURIComponent(player.id)}`}>
                  <span className="player-mark" aria-hidden="true">
                    {player.name.slice(0, 1).toLocaleUpperCase("id")}
                  </span>
                  <span className="player-copy">
                    <strong>{player.name}</strong>
                    <span>{[genderLabel(player.gender, lang), player.province, player.category].filter(Boolean).join(" · ") || t("players.categoryNa")}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
