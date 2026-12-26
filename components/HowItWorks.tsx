"use client";

import Link from "next/link";
import type { MessageKey } from "@/lib/i18n";
import { useI18n } from "./I18nProvider";

type Step = {
  n: string;
  title: MessageKey;
  text: MessageKey;
  href: string;
  cta: MessageKey;
};

const STEPS: readonly Step[] = [
  { n: "1", title: "hiw.step1.title", text: "hiw.step1.text", href: "/profil", cta: "hiw.step1.cta" },
  { n: "2", title: "hiw.step2.title", text: "hiw.step2.text", href: "/kursus", cta: "hiw.step2.cta" },
  { n: "3", title: "hiw.step3.title", text: "hiw.step3.text", href: "/jadwal", cta: "hiw.step3.cta" },
];

/** Compact three-step usage guide for the home page. */
export default function HowItWorks() {
  const { t } = useI18n();
  return (
    <section className="hiw" aria-labelledby="hiw-title">
      <p className="hiw-kicker">{t("hiw.kicker")}</p>
      <h2 id="hiw-title" className="hiw-title">
        {t("hiw.title")}
      </h2>
      <p className="hiw-lead">{t("hiw.lead")}</p>
      <ol className="hiw-list" aria-label={t("hiw.stepsAria")}>
        {STEPS.map((step) => (
          <li key={step.n} className="hiw-step">
            <span className="hiw-num" aria-hidden="true">
              {step.n}
            </span>
            <div className="hiw-body">
              <h3 className="hiw-step-title">{t(step.title)}</h3>
              <p className="hiw-step-text">{t(step.text)}</p>
              <Link className="hiw-cta" href={step.href}>
                {t(step.cta)} <span aria-hidden="true">›</span>
              </Link>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
