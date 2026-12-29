"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { LIST_HREF } from "@/lib/chrome";
import { LANGS } from "@/lib/i18n";
import { useActiveRole } from "./ActiveRoleProvider";
import { AuthControls } from "./AuthControls";
import { useI18n } from "./I18nProvider";
import { Logo } from "./Logo";

/** ID / EN toggle. Shown in the bar from 480px up, and inside the open menu below that. */
function LangSwitch({ className }: { className: string }) {
  const { t, lang, setLang } = useI18n();
  return (
    <div className={className} role="group" aria-label={t("lang.label")}>
      {LANGS.map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={lang === code}
          aria-label={t(code === "id" ? "lang.id" : "lang.en")}
          onClick={() => setLang(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export function SiteHeader() {
  const path = usePathname();
  const { t } = useI18n();
  const { user, roleReady, hasAccess } = useActiveRole();
  const [mobile, setMobile] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const toggleBtn = useRef<HTMLButtonElement>(null);
  const pendingMobileFocus = useRef(false);
  const navId = useId();
  const onHome = path === "/";
  const onEvents = path === "/jadwal" || path === "/turnamen" || !!path?.startsWith("/turnamen/");
  const onPlayers = path === "/pemain" || !!path?.startsWith("/pemain/");

  const onCourses = path === "/kursus";
  const onRankings = path === "/peringkat";
  const onResults = path === "/hasil";
  const onLive = path === "/live";
  const onPoster = path === "/poster";
  const onRegistration = path === "/pendaftaran";
  const onManage = path === "/kelola" || !!path?.startsWith("/kelola/");
  const showManage = Boolean(user && roleReady && hasAccess("event_organizer"));

  useEffect(() => {
    setMobile(false);
  }, [path]);

  useEffect(() => {
    if (!mobile || !pendingMobileFocus.current) return;
    pendingMobileFocus.current = false;
    const link = navRef.current?.querySelector("a");
    if (link instanceof HTMLAnchorElement) link.focus();
  }, [mobile]);

  useEffect(() => {
    if (!mobile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      toggleBtn.current?.focus();
      setMobile(false);
    };
    const onPointer = (e: PointerEvent) => {
      if (!headerRef.current?.contains(e.target as Node)) {
        setMobile(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [mobile]);

  const close = () => {
    setMobile(false);
  };

  return (
    <header className={`nav${mobile ? " menu-open" : ""}`} ref={headerRef}>
      <div className="wrap nav-bar">
        <a className="logo" href="/" aria-label={t("nav.homeAria")} onClick={close}>
          <Logo />
        </a>
        <nav className="navlinks" id={navId} aria-label={t("nav.main")} ref={navRef}>
          <a href="/" className={onHome ? "on" : undefined} aria-current={onHome ? "page" : undefined} onClick={close}>
            {t("nav.home")}
          </a>
          <a
            href={LIST_HREF}
            className={onEvents ? "on" : undefined}
            aria-current={onEvents ? "page" : undefined}
            onClick={close}
          >
            {t("nav.events")}
          </a>
          <a
            href="/pemain"
            className={onPlayers ? "on" : undefined}
            aria-current={onPlayers ? "page" : undefined}
            onClick={close}
          >
            {t("nav.players")}
          </a>
          <a
            href="/peringkat"
            className={onRankings ? "on" : undefined}
            aria-current={onRankings ? "page" : undefined}
            onClick={close}
          >
            {t("nav.rankings")}
          </a>
          <a
            href="/hasil"
            className={onResults ? "on" : undefined}
            aria-current={onResults ? "page" : undefined}
            onClick={close}
          >
            {t("nav.results")}
          </a>
          <a
            href="/pendaftaran"
            className={onRegistration ? "on" : undefined}
            aria-current={onRegistration ? "page" : undefined}
            onClick={close}
          >
            {t("nav.registration")}
          </a>
          <a
            href="/live"
            className={onLive ? "on" : undefined}
            aria-current={onLive ? "page" : undefined}
            onClick={close}
          >
            {t("nav.live")}
          </a>
          <a
            href="/poster"
            className={onPoster ? "on" : undefined}
            aria-current={onPoster ? "page" : undefined}
            onClick={close}
          >
            {t("nav.poster")}
          </a>
          {showManage ? (
            <a
              href="/kelola"
              className={onManage ? "on" : undefined}
              aria-current={onManage ? "page" : undefined}
              onClick={close}
            >
              {t("nav.manage")}
            </a>
          ) : null}
          <a
            href="/kursus"
            className={onCourses ? "on" : undefined}
            aria-current={onCourses ? "page" : undefined}
            onClick={close}
          >
            {t("nav.courses")}
          </a>
          <LangSwitch className="langsw langsw-menu" />
          <AuthControls variant="menu" onNavigate={close} />
        </nav>
        <form className="navsearch" action={LIST_HREF} method="get" role="search">
          <label>
            <span className="sr">{t("nav.searchEvents")}</span>
            <input type="search" name="q" placeholder={t("nav.searchEvents")} autoComplete="off" enterKeyHint="search" />
          </label>
          <button type="submit">{t("nav.search")}</button>
        </form>
        <LangSwitch className="langsw langsw-bar" />
        <AuthControls variant="bar" onNavigate={close} />
        <button
          ref={toggleBtn}
          type="button"
          className="nav-toggle"
          aria-expanded={mobile}
          aria-controls={navId}
          onClick={() => {
            setMobile((open) => {
              const next = !open;
              pendingMobileFocus.current = next;
              return next;
            });
          }}
        >
          <span className="sr">{mobile ? t("nav.closeMenu") : t("nav.openMenu")}</span>
          <span className="burger" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
