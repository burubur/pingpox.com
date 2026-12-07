"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { LIST_HREF } from "@/lib/chrome";
import { Logo } from "./Logo";

export function SiteHeader() {
  const path = usePathname();
  const [mobile, setMobile] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const toggleBtn = useRef<HTMLButtonElement>(null);
  const pendingMobileFocus = useRef(false);
  const navId = useId();
  const onHome = path === "/";
  const onEvents = path === "/turnamen" || !!path?.startsWith("/turnamen/");
  const onPlayers = path === "/pemain" || !!path?.startsWith("/pemain/");

  const onCourses = path === "/kursus";
  const onRankings = path === "/peringkat";
  const onResults = path === "/hasil";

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
            href="/peringkat"
            className={onRankings ? "on" : undefined}
            aria-current={onRankings ? "page" : undefined}
            onClick={close}
          >
            Peringkat
          </a>
          <a
            href="/hasil"
            className={onResults ? "on" : undefined}
            aria-current={onResults ? "page" : undefined}
            onClick={close}
          >
            Hasil
          </a>
          <a
            href="/kursus"
            className={onCourses ? "on" : undefined}
            aria-current={onCourses ? "page" : undefined}
            onClick={close}
          >
            Kursus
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
