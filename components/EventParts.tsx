// Presentational pieces shared by the list cards and the detail page.
// They take `today` as a prop, so they render the same on the server and the client.
import {
  fmtDay, fmtRange, daysBetween, isLive, isPast, placeLine,
  type DayKey, type Tournament,
} from "@/lib/tournament";
import { daysToDeadline, isRegistrationOpen, registrationContactText, registrationLink, registrationState } from "@/lib/registration";
import Countdown from "./Countdown";
import { useI18n } from "./I18nProvider";

/** An optional text value, or the "not announced" placeholder. */
export function Val({ v }: { v: string | null }) {
  const { t } = useI18n();
  return v === null ? <span className="na">{t("na")}</span> : <>{v}</>;
}

export function EventDate({ t }: { t: Tournament }) {
  const { t: tr, lang } = useI18n();
  return (
    <div className="when">
      {t.start ? (
        <span className="date">📅 {fmtRange(t.start, t.end, lang)}</span>
      ) : (
        <span className="date nodate">📅 {tr("na.date")}</span>
      )}
    </div>
  );
}

export function Place({ t }: { t: Tournament }) {
  const loc = placeLine(t);
  const { t: tr } = useI18n();
  return (
    <p className="place">
      {t.venue && (
        <>
          {t.venue}
          <br />
        </>
      )}
      {loc || <span className="na">{tr("na.location")}</span>}
    </p>
  );
}

export function Badges({ t, today }: { t: Tournament; today: DayKey }) {
  const { t: tr } = useI18n();
  return (
    <div className="chipsrow">
      {isLive(t, today) && <span className="badge b-live">● {tr("common.live")}</span>}
      {t.sample && <span className="badge b-sample">{tr("common.sample")}</span>}
      {t.unconfirmed ? (
        <span className="badge b-unconf">⚠ {tr("common.unconfirmed")}</span>
      ) : (
        <span className="badge b-conf">✓ {tr("common.confirmed")}</span>
      )}
      {isRegistrationOpen(t, today) && <span className="badge b-open">● {tr("reg.open")}</span>}
      {isPast(t, today) && <span className="badge b-past">{tr("common.past")}</span>}
    </div>
  );
}

export function Deadline({ t, today }: { t: Tournament; today: DayKey }) {
  const { t: tr, lang } = useI18n();
  if (!t.deadline) return <Val v={t.deadlineText} />;
  const d = daysBetween(today, t.deadline);
  return (
    <>
      {fmtDay(t.deadline, lang)}
      {d < 0 ? (
        <span className="flag closed">{tr("event.deadlineClosed")}</span>
      ) : d === 0 ? (
        <span className="flag soon">{tr("event.deadlineToday")}</span>
      ) : d <= 7 ? (
        <span className="flag soon">{tr("event.deadlineDays", { n: d })}</span>
      ) : null}
    </>
  );
}

/** Countdown (for events that have not started) plus the category badge grid. */
export function Side({ t, today }: { t: Tournament; today: DayKey }) {
  const { t: tr } = useI18n();
  return (
    <div className="side">
      {t.start && t.start > today && <Countdown start={t.start} />}
      {t.categories.length ? (
        <div className="divs" aria-label={tr("event.categoryDivision")}>
          {t.categories.map((c, i) => (
            <div className="div" key={i}>
              <span>{c}</span>
              <i aria-hidden="true">{i + 1}</i>
            </div>
          ))}
        </div>
      ) : (
        <div className="divs empty">
          <div className="div">{tr("na.category")}</div>
        </div>
      )}
    </div>
  );
}

/** Where to register: the organizer's public link as a button, a public contact as text, or "not announced". */
export function RegistrationAction({ t }: { t: Tournament }) {
  const { t: tr } = useI18n();
  const href = registrationLink(t);
  if (href) {
    return (
      <a className="btn btn-hot" href={href} target="_blank" rel="noopener noreferrer">
        {tr("reg.cta")} <span aria-hidden="true">↗</span>
        <span className="sr">{tr("common.newTab")}</span>
      </a>
    );
  }
  const contact = registrationContactText(t);
  return contact ? <p className="reg-channel">{tr("reg.contactVia", { v: contact })}</p> : <p className="na">{tr("reg.channelNa")}</p>;
}

/** One-line registration status for the detail page: open / closed / not announced. */
export function RegistrationStatus({ t, today }: { t: Tournament; today: DayKey }) {
  const { t: tr } = useI18n();
  const state = registrationState(t, today);
  const left = daysToDeadline(t, today);
  return (
    <p className={`reg-status is-${state}`}>
      {state === "open" ? (
        <>
          <b>{tr("reg.open")}</b>
          {left !== null && left <= 7 ? <> · {left === 0 ? tr("event.deadlineToday") : tr("event.deadlineDays", { n: left })}</> : null}
        </>
      ) : state === "closed" ? (
        <b>{tr("event.deadlineClosed")}</b>
      ) : (
        <span className="na">{tr("reg.tba")}</span>
      )}
    </p>
  );
}
