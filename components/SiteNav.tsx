"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { LIST_HREF, URL_CHANGE_EVENT } from "@/lib/chrome";
import { Logo } from "./Logo";

/** True when #tentang is the section in view, including when the page cannot scroll it any higher. */
function tentangInView(header: HTMLElement | null): boolean {
  const el = document.getElementById("tentang");
  if (!el) return false;
  const headerH = header?.offsetHeight ?? 60;
  const rect = el.getBoundingClientRect();
  const visible = rect.bottom > headerH + 8 && rect.top < window.innerHeight - 8;
  if (!visible) return false;
  const inReadingBand = rect.top <= Math.max(headerH + 16, window.innerHeight * 0.65);
  const atPageEnd =
    window.scrollY > 8 &&
    window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
  return inReadingBand || atPageEnd;
}

export function SiteHeader() {
  const path = usePathname();
  const [mobile, setMobile] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const toggleBtn = useRef<HTMLButtonElement>(null);
  const pendingMobileFocus = useRef(false);
  const navId = useId();
  // #tentang is a section on the current page. The underline follows whether that
  // section is in view, and also the URL after filters rewrite it. Any other hash
  // keeps the path rules: "/" is Beranda, "/turnamen" and "/turnamen/…" are Turnamen.
  // "/pemain" and "/berita" stay active from the path alone, including when
  // #tentang is in view on a short page. Only one top-level item is underlined.
  const [onAbout, setOnAbout] = useState(false);
  const pendingAbout = useRef(false);
  const suppressAbout = useRef(false);
  const onHome = !onAbout && path === "/";
  const onEvents = !onAbout && (path === "/turnamen" || !!path?.startsWith("/turnamen/"));
  const onPlayers = path === "/pemain" || !!path?.startsWith("/pemain/");
  const onNews = path === "/berita" || !!path?.startsWith("/berita/");

  useLayoutEffect(() => {
    let timer = 0;
    let raf = 0;
    const inView = () => tentangInView(headerRef.current);
    const clearTimer = () => window.clearTimeout(timer);

    const applyViewport = () => {
      if (pendingAbout.current && window.location.hash === "#tentang" && !inView()) return;
      pendingAbout.current = false;
      clearTimer();
      if (suppressAbout.current) {
        if (!inView()) suppressAbout.current = false;
        return;
      }
      setOnAbout(inView());
    };

    const arm = () => {
      suppressAbout.current = false;
      clearTimer();
      setOnAbout(true);
      if (inView()) {
        pendingAbout.current = false;
        return;
      }
      pendingAbout.current = true;
      timer = window.setTimeout(() => {
        pendingAbout.current = false;
        if (suppressAbout.current) return;
        setOnAbout(inView());
      }, 1500);
    };

    const onScroll = () => {
      const visible = inView();
      if (suppressAbout.current) {
        if (!visible) suppressAbout.current = false;
        else return;
      }
      if (visible) {
        pendingAbout.current = false;
        clearTimer();
        setOnAbout(true);
        return;
      }
      if (pendingAbout.current && window.location.hash === "#tentang") return;
      pendingAbout.current = false;
      setOnAbout(false);
    };

    // Home filters call history.replaceState, which drops #tentang and fires
    // neither hashchange nor popstate. A cleared hash turns the underline off
    // until the section leaves the viewport and the reader comes back.
    const onUrl = () => {
      pendingAbout.current = false;
      clearTimer();
      if (window.location.hash === "#tentang") {
        suppressAbout.current = false;
        setOnAbout(inView());
        return;
      }
      suppressAbout.current = true;
      setOnAbout(false);
    };

    const onHash = () => {
      if (window.location.hash === "#tentang") {
        arm();
        return;
      }
      pendingAbout.current = false;
      clearTimer();
      if (suppressAbout.current) return;
      setOnAbout(inView());
    };

    const onPop = () => {
      pendingAbout.current = false;
      clearTimer();
      suppressAbout.current = false;
      if (window.location.hash === "#tentang") {
        if (inView()) setOnAbout(true);
        else arm();
        return;
      }
      setOnAbout(inView());
    };

    if (window.location.hash === "#tentang") {
      if (inView()) setOnAbout(true);
      else arm();
    } else {
      suppressAbout.current = false;
      pendingAbout.current = false;
      setOnAbout(inView());
    }

    const onScrollRaf = () => {
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(onScroll);
    };

    window.addEventListener("scroll", onScrollRaf, { passive: true });
    window.addEventListener("resize", onScrollRaf);
    window.addEventListener("hashchange", onHash);
    window.addEventListener("popstate", onPop);
    window.addEventListener(URL_CHANGE_EVENT, onUrl);
    window.addEventListener("scrollend", applyViewport);
    return () => {
      window.cancelAnimationFrame(raf);
      clearTimer();
      window.removeEventListener("scroll", onScrollRaf);
      window.removeEventListener("resize", onScrollRaf);
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("popstate", onPop);
      window.removeEventListener(URL_CHANGE_EVENT, onUrl);
      window.removeEventListener("scrollend", applyViewport);
    };
  }, [path]);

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
        <a className="logo" href="/" aria-label="Beranda PingpoX" onClick={close}>
          <Logo />
        </a>
        <nav className="navlinks" id={navId} aria-label="Utama" ref={navRef}>
          <a href="/" className={onHome ? "on" : undefined} aria-current={onHome ? "page" : undefined} onClick={close}>
            Beranda
          </a>
          <a
            href={LIST_HREF}
            className={onEvents ? "on" : undefined}
            aria-current={onEvents ? "page" : undefined}
            onClick={close}
          >
            Turnamen
          </a>
          <a
            href="/pemain"
            className={onPlayers ? "on" : undefined}
            aria-current={onPlayers ? "page" : undefined}
            onClick={close}
          >
            Pemain
          </a>
          <a
            href="/berita"
            className={onNews ? "on" : undefined}
            aria-current={onNews ? "page" : undefined}
            onClick={close}
          >
            Berita
          </a>
          <a
            href="#tentang"
            className={onAbout && !onPlayers && !onNews ? "on" : undefined}
            aria-current={onAbout && !onPlayers && !onNews ? "location" : undefined}
            onClick={(e) => {
              suppressAbout.current = false;
              pendingAbout.current = !tentangInView(headerRef.current);
              setOnAbout(true);
              close();
              if (window.location.hash !== "#tentang") return;
              e.preventDefault();
              document.getElementById("tentang")?.scrollIntoView({ block: "start" });
            }}
          >
            Tentang data
          </a>
        </nav>
        <form className="navsearch" action={LIST_HREF} method="get" role="search">
          <label>
            <span className="sr">Cari turnamen</span>
            <input type="search" name="q" placeholder="Cari turnamen" autoComplete="off" enterKeyHint="search" />
          </label>
          <button type="submit">Cari</button>
        </form>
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
          <span className="sr">{mobile ? "Tutup menu" : "Buka menu"}</span>
          <span className="burger" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
