"use client";

import Link from "next/link";
import { LIST_HREF } from "@/lib/chrome";
import { useI18n } from "./I18nProvider";

const PILLARS = [
  { href: LIST_HREF, title: "about.tournamentsTitle", text: "about.tournamentsText", cta: "about.tournamentsCta" },
  { href: "/kursus", title: "about.coachingTitle", text: "about.coachingText", cta: "about.coachingCta" },
  { href: "/lokasi", title: "about.venuesTitle", text: "about.venuesText", cta: "about.venuesCta" },
  { href: "/pemain", title: "about.communityTitle", text: "about.communityText", cta: "about.communityCta" },
] as const;

export function AboutPage() {
  const { t } = useI18n();
  return (
    <div className="hub about-page" id="tentang-situs">
      <div className="hub-head about-head">
        <div className="wrap hub-head-row">
          <div>
            <p className="lbl">{t("about.kicker")}</p>
            <h1 className="page-title">{t("about.title")}</h1>
          </div>
        </div>
      </div>
      <main className="wrap hub-main">
        <section className="about-lead" aria-labelledby="about-lead-title">
          <h2 id="about-lead-title">{t("about.leadTitle")}</h2>
          <p>{t("about.lead")}</p>
          <p>{t("about.leadMore")}</p>
        </section>
        <section aria-labelledby="about-pillars-title">
          <h2 id="about-pillars-title" className="group-h">
            {t("about.pillarsTitle")}
          </h2>
          <ul className="about-grid">
            {PILLARS.map((pillar) => (
              <li key={pillar.href}>
                <article className="about-card">
                  <h3>{t(pillar.title)}</h3>
                  <p>{t(pillar.text)}</p>
                  <Link className="hub-go" href={pillar.href}>
                    {t(pillar.cta)}
                  </Link>
                </article>
              </li>
            ))}
          </ul>
        </section>
        <section className="about-note" aria-labelledby="about-data-title">
          <h2 id="about-data-title">{t("about.dataTitle")}</h2>
          <p>{t("about.dataText")}</p>
          <p>{t("about.privacyText")}</p>
        </section>
      </main>
    </div>
  );
}
