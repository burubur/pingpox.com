"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { MessageKey } from "@/lib/i18n";
import {
  DEFAULT_SETTINGS,
  EXAMPLE_PLAYERS,
  EXAMPLE_SEEDS,
  MAX_TABLES,
  emptyStore,
  findSamePlayer,
  loadStore,
  newId,
  norm,
  runDraw,
  saveStore,
  type Entry,
  type EventSettings,
  type ManagedEvent,
  type Player,
  type Store,
} from "@/lib/match-mgmt";
import { useI18n } from "./I18nProvider";

type Tab = "players" | "settings" | "seeds" | "draw" | "directory";
const TABS: { id: Tab; label: MessageKey }[] = [
  { id: "players", label: "mm.tab.players" },
  { id: "settings", label: "mm.tab.settings" },
  { id: "seeds", label: "mm.tab.seeds" },
  { id: "draw", label: "mm.tab.draw" },
  { id: "directory", label: "mm.tab.directory" },
];

/** Tables 1–7 of the example board have a scoreboard with a match; higher tables show "no match". */
const SCORE_TABLES = 7;

type Notice = { text: string; tone: "ok" | "warn" } | null;

export default function MatchManagement() {
  const { t, lang } = useI18n();
  const [store, setStore] = useState<Store | null>(null);
  const [tab, setTab] = useState<Tab>("players");
  const [notice, setNotice] = useState<Notice>(null);

  // Load after mount so the server-rendered HTML and the first client render match.
  useEffect(() => {
    setStore(loadStore() ?? emptyStore());
  }, []);

  /** Applies a change and saves it. Returns false (and shows a warning) when saving failed. */
  const update = (fn: (s: Store) => Store): boolean => {
    if (!store) return false;
    const next = fn(store);
    const ok = saveStore(next);
    setStore(next);
    if (!ok) setNotice({ text: t("mm.saveFailed"), tone: "warn" });
    return ok;
  };
  /** Shows a success notice only when the change was saved. */
  const done = (saved: boolean, text: string) => {
    if (saved) setNotice({ text, tone: "ok" });
  };

  const event = store?.events.find((e) => e.id === store.activeId) ?? store?.events[0];
  const playersById = useMemo(() => new Map((store?.players ?? []).map((p) => [p.id, p])), [store]);

  if (!store || !event) {
    return (
      <main className="mm">
        <div className="wrap mm-body">
          <p className="mm-muted">{t("mm.loading")}</p>
        </div>
      </main>
    );
  }

  const eventName = (e: ManagedEvent) => e.settings.name.trim() || t("mm.untitled");

  const patchEvent = (s: Store, id: string, fn: (e: ManagedEvent) => ManagedEvent): Store => ({
    ...s,
    events: s.events.map((e) => (e.id === id ? fn(e) : e)),
  });

  // ---------- participants ----------

  const addEntry = (s: Store, playerId: string, category: string): Store =>
    patchEvent(s, event.id, (e) =>
      e.entries.some((x) => x.playerId === playerId)
        ? e
        : { ...e, entries: [...e.entries, { playerId, category, seed: null }], draw: null },
    );

  /** Returns true when the player was added to the event. */
  const registerNew = (form: { name: string; region: string; age: number; ptm: string; category: string }): boolean => {
    const existing = findSamePlayer(store.players, form);
    if (existing && event.entries.some((x) => x.playerId === existing.id)) {
      setNotice({ text: t("mm.alreadyInEvent", { name: existing.name }), tone: "warn" });
      return false;
    }
    const player: Player = existing ?? {
      id: newId("p"),
      name: form.name.trim(),
      region: form.region.trim(),
      age: form.age,
      ptm: form.ptm.trim(),
    };
    const saved = update((s) => {
      const withPlayer = existing ? s : { ...s, players: [...s.players, player] };
      return addEntry(withPlayer, player.id, form.category.trim() || event.settings.division);
    });
    done(saved, existing ? t("mm.addedExisting", { name: player.name }) : t("mm.registered", { name: player.name }));
    return true;
  };

  const addFromDirectory = (playerId: string) => {
    const p = playersById.get(playerId);
    const saved = update((s) => addEntry(s, playerId, event.settings.division));
    if (p) done(saved, t("mm.addedFromDirectory", { name: p.name }));
  };

  const removeEntry = (playerId: string) => {
    update((s) =>
      patchEvent(s, event.id, (e) => ({
        ...e,
        entries: renumber(e.entries.filter((x) => x.playerId !== playerId)),
        draw: null,
      })),
    );
  };

  const loadExample = () => {
    const saved = update((s) => {
      const players = [...s.players];
      const ids: string[] = [];
      for (const ex of EXAMPLE_PLAYERS) {
        const found = findSamePlayer(players, ex);
        if (found) {
          ids.push(found.id);
        } else {
          const p: Player = { ...ex, id: newId("p"), example: true };
          players.push(p);
          ids.push(p.id);
        }
      }
      const division = event.settings.division.trim() || t("mm.exampleDivision");
      const entries: Entry[] = ids.map((playerId, i) => ({
        playerId,
        category: division,
        seed: i < EXAMPLE_SEEDS ? i + 1 : null,
      }));
      const settings: EventSettings = {
        ...event.settings,
        name: event.settings.name.trim() || t("mm.exampleEvent"),
        division,
      };
      return {
        ...patchEvent(s, event.id, (e) => ({ ...e, settings, entries, draw: null, example: true })),
        players,
      };
    });
    done(saved, t("mm.exampleLoaded", { n: EXAMPLE_PLAYERS.length }));
  };

  const clearParticipants = () => {
    if (!window.confirm(t("mm.confirmClear"))) return;
    const saved = update((s) => patchEvent(s, event.id, (e) => ({ ...e, entries: [], draw: null, example: false })));
    done(saved, t("mm.cleared"));
  };

  // ---------- events ----------

  const switchEvent = (id: string) => {
    // Keep the save-failure warning when the switch could not be stored.
    if (update((s) => ({ ...s, activeId: id }))) setNotice(null);
  };

  const newEvent = () => {
    const ev: ManagedEvent = { id: newId("ev"), settings: { ...DEFAULT_SETTINGS }, entries: [], draw: null };
    const saved = update((s) => ({ ...s, events: [...s.events, ev], activeId: ev.id }));
    setTab("settings");
    done(saved, t("mm.eventCreated"));
  };

  const duplicateEvent = () => {
    const ev: ManagedEvent = {
      id: newId("ev"),
      settings: { ...event.settings, name: t("mm.copyName", { name: eventName(event) }) },
      entries: [],
      draw: null,
    };
    const saved = update((s) => ({ ...s, events: [...s.events, ev], activeId: ev.id }));
    setTab("settings");
    done(saved, t("mm.duplicated", { name: eventName(event) }));
  };

  const deleteEvent = () => {
    if (store.events.length < 2 || !window.confirm(t("mm.confirmDeleteEvent", { name: eventName(event) }))) return;
    const saved = update((s) => {
      const events = s.events.filter((e) => e.id !== event.id);
      return { ...s, events, activeId: events[0].id };
    });
    if (saved) setNotice(null);
  };

  const saveSettings = (settings: EventSettings) => {
    const saved = update((s) =>
      patchEvent(s, event.id, (e) => {
        const drawAffected =
          e.settings.format !== settings.format ||
          e.settings.poolSize !== settings.poolSize ||
          e.settings.tables !== settings.tables ||
          e.settings.startTime !== settings.startTime ||
          e.settings.endTime !== settings.endTime;
        return { ...e, settings, draw: drawAffected ? null : e.draw };
      }),
    );
    done(saved, t("mm.settingsSaved"));
  };

  // ---------- seeding ----------

  const toggleSeed = (playerId: string) => {
    update((s) =>
      patchEvent(s, event.id, (e) => {
        const target = e.entries.find((x) => x.playerId === playerId);
        if (!target) return e;
        if (target.seed !== null) {
          return { ...e, entries: renumber(e.entries.map((x) => (x.playerId === playerId ? { ...x, seed: null } : x))), draw: null };
        }
        const next = Math.max(0, ...e.entries.map((x) => x.seed ?? 0)) + 1;
        return { ...e, entries: e.entries.map((x) => (x.playerId === playerId ? { ...x, seed: next } : x)), draw: null };
      }),
    );
  };

  const moveSeed = (playerId: string, dir: -1 | 1) => {
    update((s) =>
      patchEvent(s, event.id, (e) => {
        const seeds = e.entries.filter((x) => x.seed !== null).sort((a, b) => (a.seed ?? 0) - (b.seed ?? 0));
        const i = seeds.findIndex((x) => x.playerId === playerId);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= seeds.length) return e;
        const a = seeds[i];
        const b = seeds[j];
        return {
          ...e,
          entries: e.entries.map((x) => (x.playerId === a.playerId ? { ...x, seed: b.seed } : x.playerId === b.playerId ? { ...x, seed: a.seed } : x)),
          draw: null,
        };
      }),
    );
  };

  const clearSeeds = () => {
    update((s) => patchEvent(s, event.id, (e) => ({ ...e, entries: e.entries.map((x) => ({ ...x, seed: null })), draw: null })));
  };

  // ---------- draw ----------

  const doDraw = () => {
    const draw = runDraw(event, store.players);
    if (!draw) {
      setNotice({ text: t("mm.needTwo"), tone: "warn" });
      return;
    }
    const saved = update((s) => patchEvent(s, event.id, (e) => ({ ...e, draw })));
    done(saved, event.draw ? t("mm.redrawn") : t("mm.drawn"));
  };

  const seedOf = (playerId: string) => event.entries.find((x) => x.playerId === playerId)?.seed ?? null;
  const seedCount = event.entries.filter((x) => x.seed !== null).length;

  return (
    <main className="mm">
      <header className="mm-head">
        <div className="wrap">
          <p className="mm-kicker">
            <span className="mm-trial">{t("mm.trial")}</span>
          </p>
          <h1 className="mm-title">{t("mm.title")}</h1>
          <p className="mm-lead">{t("mm.lead")}</p>

          <div className="mm-eventbar">
            <label className="mm-field mm-eventpick">
              <span>{t("mm.activeEvent")}</span>
              <select value={event.id} onChange={(e) => switchEvent(e.target.value)}>
                {store.events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {eventName(e)}
                    {e.settings.division ? ` · ${e.settings.division}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <div className="mm-eventbtns">
              <button type="button" className="mm-btn mm-btn-ghost" onClick={newEvent}>
                + {t("mm.newEvent")}
              </button>
              <button type="button" className="mm-btn mm-btn-ghost" onClick={duplicateEvent}>
                ⧉ {t("mm.duplicate")}
              </button>
              {store.events.length > 1 ? (
                <button type="button" className="mm-btn mm-btn-ghost mm-btn-danger" onClick={deleteEvent}>
                  {t("mm.deleteEvent")}
                </button>
              ) : null}
            </div>
          </div>
          <p className="mm-summary">
            <span>{event.settings.format === "pool" ? t("mm.format.pool") : t("mm.format.knockout")}</span>
            {event.settings.format === "pool" ? <span>{t("mm.sum.pool", { size: event.settings.poolSize, adv: event.settings.advance })}</span> : null}
            <span>{t("mm.sum.tables", { n: event.settings.tables })}</span>
            <span>
              {event.settings.startTime}–{event.settings.endTime}
            </span>
            <span>{t("mm.sum.players", { n: event.entries.length })}</span>
            <span>{t("mm.sum.seeds", { n: seedCount })}</span>
          </p>
        </div>
      </header>

      <div className="mm-tabs" role="tablist" aria-label={t("mm.tabsAria")}>
        <div className="wrap mm-tabs-in">
          {TABS.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              id={`mm-tab-${x.id}`}
              aria-selected={tab === x.id}
              aria-controls={`mm-panel-${x.id}`}
              className={tab === x.id ? "on" : undefined}
              onClick={() => setTab(x.id)}
            >
              {t(x.label)}
              {x.id === "players" ? <small>{event.entries.length}</small> : null}
              {x.id === "directory" ? <small>{store.players.length}</small> : null}
            </button>
          ))}
        </div>
      </div>

      <div className="wrap mm-body">
        {notice ? (
          <p className={`mm-notice mm-notice-${notice.tone}`} role="status">
            {notice.text}
          </p>
        ) : null}

        <section role="tabpanel" id={`mm-panel-${tab}`} aria-labelledby={`mm-tab-${tab}`} className="mm-panel">
          {tab === "players" ? (
            <PlayersTab
              store={store}
              event={event}
              playersById={playersById}
              onRegister={registerNew}
              onAddFromDirectory={addFromDirectory}
              onRemove={removeEntry}
              onLoadExample={loadExample}
              onClear={clearParticipants}
            />
          ) : null}
          {tab === "settings" ? <SettingsTab key={event.id} event={event} onSave={saveSettings} onDuplicate={duplicateEvent} /> : null}
          {tab === "seeds" ? (
            <SeedsTab event={event} playersById={playersById} onToggle={toggleSeed} onMove={moveSeed} onClear={clearSeeds} onNext={() => setTab("draw")} />
          ) : null}
          {tab === "draw" ? <DrawTab event={event} playersById={playersById} seedOf={seedOf} onDraw={doDraw} lang={lang} /> : null}
          {tab === "directory" ? <DirectoryTab store={store} event={event} onAdd={addFromDirectory} /> : null}
        </section>

        <p className="mm-local">{t("mm.localNote")}</p>
      </div>
    </main>
  );
}

/** Seeds 1..k without gaps, keeping their order. */
function renumber(entries: Entry[]): Entry[] {
  const order = entries
    .filter((x) => x.seed !== null)
    .sort((a, b) => (a.seed ?? 0) - (b.seed ?? 0))
    .map((x) => x.playerId);
  return entries.map((x) => (x.seed === null ? x : { ...x, seed: order.indexOf(x.playerId) + 1 }));
}

function SeedBadge({ seed }: { seed: number | null }) {
  const { t } = useI18n();
  if (seed === null) return null;
  return (
    <span className="mm-seed" title={t("mm.seedTitle", { n: seed })}>
      {t("mm.seedBadge", { n: seed })}
    </span>
  );
}

function ExampleTag({ show }: { show?: boolean }) {
  const { t } = useI18n();
  return show ? <span className="mm-example">{t("mm.example")}</span> : null;
}

function PlayerMeta({ p }: { p: Player }) {
  const { t } = useI18n();
  return (
    <span className="mm-meta">
      {p.ptm || "–"} · {p.region || "–"} · {t("mm.ageShort", { n: p.age })}
    </span>
  );
}

// ---------- participants tab ----------

function PlayersTab({
  store,
  event,
  playersById,
  onRegister,
  onAddFromDirectory,
  onRemove,
  onLoadExample,
  onClear,
}: {
  store: Store;
  event: ManagedEvent;
  playersById: Map<string, Player>;
  onRegister: (f: { name: string; region: string; age: number; ptm: string; category: string }) => boolean;
  onAddFromDirectory: (id: string) => void;
  onRemove: (id: string) => void;
  onLoadExample: () => void;
  onClear: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [age, setAge] = useState("");
  const [ptm, setPtm] = useState("");
  const [category, setCategory] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  const inEvent = new Set(event.entries.map((x) => x.playerId));
  const q = norm(query);
  const matches = q
    ? store.players.filter((p) => norm(p.name).includes(q) || norm(p.ptm).includes(q) || norm(p.region).includes(q))
    : store.players;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const ageNum = Number(age);
    if (!name.trim() || !region.trim() || !ptm.trim() || !age.trim()) {
      setError(t("mm.errRequired"));
      return;
    }
    if (!Number.isInteger(ageNum) || ageNum < 4 || ageNum > 99) {
      setError(t("mm.errAge"));
      return;
    }
    setError("");
    // Keep the typed values when the registration was rejected (for example, already in the event).
    if (!onRegister({ name, region, age: ageNum, ptm, category })) return;
    setName("");
    setAge("");
  };

  return (
    <>
      <div className="mm-actions">
        <button type="button" className="mm-btn mm-btn-primary" onClick={onLoadExample}>
          {t("mm.loadExample")}
        </button>
        <button type="button" className="mm-btn mm-btn-outline" onClick={onClear} disabled={event.entries.length === 0}>
          {t("mm.clearParticipants")}
        </button>
      </div>

      <form className="mm-card" onSubmit={submit} noValidate>
        <h2 className="mm-h">{t("mm.formTitle")}</h2>
        <p className="mm-hint">{t("mm.formHint")}</p>
        <div className="mm-form">
          <label className="mm-field mm-span2">
            <span>{t("mm.f.name")}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" maxLength={60} required />
          </label>
          <label className="mm-field">
            <span>{t("mm.f.region")}</span>
            <input value={region} onChange={(e) => setRegion(e.target.value)} autoComplete="off" maxLength={60} placeholder={t("mm.f.regionPh")} required />
          </label>
          <label className="mm-field">
            <span>{t("mm.f.age")}</span>
            <input value={age} onChange={(e) => setAge(e.target.value)} inputMode="numeric" type="number" min={4} max={99} required />
          </label>
          <label className="mm-field">
            <span>{t("mm.f.ptm")}</span>
            <input value={ptm} onChange={(e) => setPtm(e.target.value)} autoComplete="off" maxLength={60} required />
          </label>
          <label className="mm-field">
            <span>{t("mm.f.category")}</span>
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              autoComplete="off"
              maxLength={60}
              placeholder={event.settings.division || t("mm.f.categoryPh")}
            />
          </label>
        </div>
        {error ? (
          <p className="mm-error" role="alert">
            {error}
          </p>
        ) : null}
        <button type="submit" className="mm-btn mm-btn-primary mm-block">
          {t("mm.register")}
        </button>
      </form>

      <div className="mm-card">
        <h2 className="mm-h">{t("mm.pickTitle")}</h2>
        <p className="mm-hint">{t("mm.pickHint")}</p>
        <label className="mm-field">
          <span className="sr">{t("mm.searchLabel")}</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("mm.searchPh")} />
        </label>
        {store.players.length === 0 ? (
          <p className="mm-empty">{t("mm.directoryEmpty")}</p>
        ) : matches.length === 0 ? (
          <p className="mm-empty">{t("mm.noMatch")}</p>
        ) : (
          <ul className="mm-list mm-picklist">
            {matches.map((p) => (
              <li key={p.id} className="mm-row">
                <div className="mm-row-main">
                  <strong>
                    {p.name} <ExampleTag show={p.example} />
                  </strong>
                  <PlayerMeta p={p} />
                </div>
                {inEvent.has(p.id) ? (
                  <span className="mm-in">{t("mm.inEvent")}</span>
                ) : (
                  <button type="button" className="mm-btn mm-btn-small" onClick={() => onAddFromDirectory(p.id)} aria-label={t("mm.addAria", { name: p.name })}>
                    + {t("mm.add")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mm-card">
        <h2 className="mm-h">
          {t("mm.eventListTitle")} <span className="mm-count">{event.entries.length}</span>
        </h2>
        {event.entries.length === 0 ? (
          <p className="mm-empty">{t("mm.eventEmpty")}</p>
        ) : (
          <ol className="mm-list">
            {event.entries.map((x, i) => {
              const p = playersById.get(x.playerId);
              if (!p) return null;
              return (
                <li key={x.playerId} className="mm-row">
                  <span className="mm-no">{i + 1}</span>
                  <div className="mm-row-main">
                    <strong>
                      {p.name} <SeedBadge seed={x.seed} /> <ExampleTag show={p.example} />
                    </strong>
                    <PlayerMeta p={p} />
                    {x.category ? <span className="mm-cat">{x.category}</span> : null}
                  </div>
                  <button type="button" className="mm-x" onClick={() => onRemove(x.playerId)} aria-label={t("mm.removeAria", { name: p.name })}>
                    ✕
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </>
  );
}

// ---------- settings tab ----------

function SettingsTab({ event, onSave, onDuplicate }: { event: ManagedEvent; onSave: (s: EventSettings) => void; onDuplicate: () => void }) {
  const { t } = useI18n();
  const [s, setS] = useState<EventSettings>(event.settings);
  const set = <K extends keyof EventSettings>(k: K, v: EventSettings[K]) => setS((prev) => ({ ...prev, [k]: v }));
  const dirty = JSON.stringify(s) !== JSON.stringify(event.settings);

  return (
    <>
      <form
        className="mm-card"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ ...s, name: s.name.trim(), division: s.division.trim() });
        }}
      >
        <h2 className="mm-h">{t("mm.settingsTitle")}</h2>
        <p className="mm-hint">{t("mm.settingsHint")}</p>
        <div className="mm-form">
          <label className="mm-field mm-span2">
            <span>{t("mm.s.name")}</span>
            <input value={s.name} onChange={(e) => set("name", e.target.value)} maxLength={80} />
          </label>
          <label className="mm-field mm-span2">
            <span>{t("mm.s.division")}</span>
            <input value={s.division} onChange={(e) => set("division", e.target.value)} maxLength={60} placeholder={t("mm.f.categoryPh")} />
          </label>

          <fieldset className="mm-field mm-span2 mm-choice">
            <legend>{t("mm.s.format")}</legend>
            <div className="mm-seg">
              {(["pool", "knockout"] as const).map((f) => (
                <button key={f} type="button" aria-pressed={s.format === f} className={s.format === f ? "on" : undefined} onClick={() => set("format", f)}>
                  {f === "pool" ? t("mm.format.pool") : t("mm.format.knockout")}
                </button>
              ))}
            </div>
          </fieldset>

          {s.format === "pool" ? (
            <>
              <fieldset className="mm-field mm-choice">
                <legend>{t("mm.s.poolSize")}</legend>
                <div className="mm-seg">
                  {([3, 4, 5] as const).map((n) => (
                    <button key={n} type="button" aria-pressed={s.poolSize === n} className={s.poolSize === n ? "on" : undefined} onClick={() => set("poolSize", n)}>
                      {n}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="mm-field mm-choice">
                <legend>{t("mm.s.advance")}</legend>
                <div className="mm-seg">
                  {([1, 2] as const).map((n) => (
                    <button key={n} type="button" aria-pressed={s.advance === n} className={s.advance === n ? "on" : undefined} onClick={() => set("advance", n)}>
                      {n}
                    </button>
                  ))}
                </div>
              </fieldset>
            </>
          ) : null}

          <label className="mm-field">
            <span>{t("mm.s.start")}</span>
            <input type="time" value={s.startTime} onChange={(e) => set("startTime", e.target.value)} />
          </label>
          <label className="mm-field">
            <span>{t("mm.s.end")}</span>
            <input type="time" value={s.endTime} onChange={(e) => set("endTime", e.target.value)} />
          </label>
          <label className="mm-field mm-span2">
            <span>{t("mm.s.tables")}</span>
            <select value={s.tables} onChange={(e) => set("tables", Number(e.target.value))}>
              {Array.from({ length: MAX_TABLES }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button type="submit" className="mm-btn mm-btn-primary mm-block" disabled={!dirty}>
          {t("mm.saveSettings")}
        </button>
      </form>

      <div className="mm-card">
        <h2 className="mm-h">{t("mm.templateTitle")}</h2>
        <p className="mm-hint">{t("mm.templateHint")}</p>
        <button type="button" className="mm-btn mm-btn-outline mm-block" onClick={onDuplicate}>
          ⧉ {t("mm.duplicate")}
        </button>
      </div>
    </>
  );
}

// ---------- seeding tab ----------

function SeedsTab({
  event,
  playersById,
  onToggle,
  onMove,
  onClear,
  onNext,
}: {
  event: ManagedEvent;
  playersById: Map<string, Player>;
  onToggle: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onClear: () => void;
  onNext: () => void;
}) {
  const { t } = useI18n();
  const seeds = event.entries.filter((x) => x.seed !== null).sort((a, b) => (a.seed ?? 0) - (b.seed ?? 0));
  const rest = event.entries.filter((x) => x.seed === null);

  const row = (x: Entry, i: number, seeded: boolean) => {
    const p = playersById.get(x.playerId);
    if (!p) return null;
    return (
      <li key={x.playerId} className={`mm-row${seeded ? " mm-row-seeded" : ""}`}>
        {seeded ? <span className="mm-seed mm-seed-big">{x.seed}</span> : <span className="mm-no">{i + 1}</span>}
        <div className="mm-row-main">
          <strong>
            {p.name} <ExampleTag show={p.example} />
          </strong>
          <PlayerMeta p={p} />
        </div>
        {seeded ? (
          <span className="mm-seedctl">
            <button type="button" onClick={() => onMove(x.playerId, -1)} disabled={i === 0} aria-label={t("mm.seedUp", { name: p.name })}>
              ↑
            </button>
            <button type="button" onClick={() => onMove(x.playerId, 1)} disabled={i === seeds.length - 1} aria-label={t("mm.seedDown", { name: p.name })}>
              ↓
            </button>
            <button type="button" className="mm-x" onClick={() => onToggle(x.playerId)} aria-label={t("mm.unseedAria", { name: p.name })}>
              ✕
            </button>
          </span>
        ) : (
          <button type="button" className="mm-btn mm-btn-small" onClick={() => onToggle(x.playerId)} aria-label={t("mm.seedAria", { name: p.name })}>
            {t("mm.makeSeed", { n: seeds.length + 1 })}
          </button>
        )}
      </li>
    );
  };

  return (
    <>
      <div className="mm-card">
        <div className="mm-card-head">
          <h2 className="mm-h">{t("mm.seedsTitle")}</h2>
          {seeds.length > 0 ? (
            <button type="button" className="mm-link" onClick={onClear}>
              {t("mm.clearSeeds")}
            </button>
          ) : null}
        </div>
        <p className="mm-hint">{event.settings.format === "pool" ? t("mm.seedsHintPool") : t("mm.seedsHintKo")}</p>
        {event.entries.length === 0 ? <p className="mm-empty">{t("mm.eventEmpty")}</p> : null}
        {seeds.length > 0 ? (
          <ol className="mm-list">{seeds.map((x, i) => row(x, i, true))}</ol>
        ) : event.entries.length > 0 ? (
          <p className="mm-empty">{t("mm.noSeeds")}</p>
        ) : null}
      </div>
      {rest.length > 0 ? (
        <div className="mm-card">
          <h2 className="mm-h">
            {t("mm.unseededTitle")} <span className="mm-count">{rest.length}</span>
          </h2>
          <ol className="mm-list">{rest.map((x, i) => row(x, i, false))}</ol>
        </div>
      ) : null}
      {event.entries.length >= 2 ? (
        <button type="button" className="mm-btn mm-btn-primary mm-block" onClick={onNext}>
          {t("mm.toDraw")} ›
        </button>
      ) : null}
    </>
  );
}

// ---------- draw tab ----------

function ScoreLink({ table }: { table: number | null }) {
  const { t } = useI18n();
  if (table === null) return null;
  if (table > SCORE_TABLES) return <span className="mm-table">{t("mm.table", { n: table })}</span>;
  return (
    <Link className="mm-table mm-table-link" href={`/meja/${table}/skor`} aria-label={t("mm.scoreAria", { n: table })}>
      {t("mm.table", { n: table })} <span aria-hidden="true">›</span>
    </Link>
  );
}

function DrawTab({
  event,
  playersById,
  seedOf,
  onDraw,
  lang,
}: {
  event: ManagedEvent;
  playersById: Map<string, Player>;
  seedOf: (id: string) => number | null;
  onDraw: () => void;
  lang: "id" | "en";
}) {
  const { t } = useI18n();
  const draw = event.draw;
  const name = (id: string | null) => (id === null ? "" : playersById.get(id)?.name ?? "?");
  const enough = event.entries.length >= 2;
  const drawnAt = draw ? new Date(draw.at).toLocaleTimeString(lang === "en" ? "en-GB" : "id-ID", { hour: "2-digit", minute: "2-digit" }) : "";

  // A short pool cannot send more players on than it has opponents: at most size - 1 advance.
  const advanceIn = (pool: { players: string[] }) => Math.min(event.settings.advance, Math.max(0, pool.players.length - 1));

  const playerLine = (id: string, i: number, advance: number) => {
    const p = playersById.get(id);
    if (!p) return null;
    return (
      <li key={id} className={`mm-pp${i < advance ? " mm-pp-adv" : ""}`}>
        <span className="mm-no">{i + 1}</span>
        <div className="mm-row-main">
          <strong>
            {p.name} <SeedBadge seed={seedOf(id)} />
          </strong>
          <PlayerMeta p={p} />
        </div>
        {i < advance ? (
          <span className="mm-adv" title={t("mm.advances")}>
            ✓
          </span>
        ) : null}
      </li>
    );
  };

  return (
    <>
      <div className="mm-card mm-drawbar">
        <h2 className="mm-h">{t("mm.drawTitle")}</h2>
        <p className="mm-hint">
          {event.settings.format === "pool"
            ? t("mm.drawHintPool", { size: event.settings.poolSize, adv: event.settings.advance })
            : t("mm.drawHintKo")}
        </p>
        <button type="button" className="mm-btn mm-btn-primary mm-block mm-drawbtn" onClick={onDraw} disabled={!enough}>
          {draw ? t("mm.redraw") : t("mm.drawNow")}
        </button>
        {!enough ? <p className="mm-empty">{t("mm.needTwo")}</p> : null}
        {draw ? (
          <p className="mm-drawn">
            {t("mm.drawnAt", { time: drawnAt })} · {t("mm.sum.players", { n: event.entries.length })}
            {draw.kind === "pool" ? ` · ${t("mm.poolCount", { n: draw.pools.length })}` : ` · ${t("mm.bracketSize", { n: draw.size })}`}
          </p>
        ) : null}
        {draw?.kind === "pool" ? (
          <p className="mm-drawn">{draw.ptmClashes === 0 ? t("mm.ptmOk") : t("mm.ptmClash", { n: draw.ptmClashes })}</p>
        ) : null}
      </div>

      {draw?.kind === "pool" ? (
        <div className="mm-pools">
          {draw.pools.map((pool) => (
            <article key={pool.name} className="mm-pool">
              <header className="mm-pool-head">
                <h3>{t("mm.pool", { name: pool.name })}</h3>
                <span className="mm-pool-adv">{t("mm.topAdvance", { n: advanceIn(pool) })}</span>
              </header>
              <ol className="mm-list mm-plist">{pool.players.map((id, i) => playerLine(id, i, advanceIn(pool)))}</ol>
              <h4 className="mm-sub">{t("mm.pairings")}</h4>
              <ul className="mm-matches">
                {pool.matches.map((m, i) => (
                  <li key={i} className="mm-match">
                    <span className="mm-round">{t("mm.round", { n: m.round })}</span>
                    <span className="mm-vs">
                      <span>
                        {name(m.a)} <SeedBadge seed={seedOf(m.a)} />
                      </span>
                      <em>vs</em>
                      <span>
                        {name(m.b)} <SeedBadge seed={seedOf(m.b)} />
                      </span>
                    </span>
                    <span className="mm-when">
                      {m.time ? <span className="mm-time">{m.time}</span> : null}
                      <ScoreLink table={m.table} />
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      ) : null}

      {draw?.kind === "knockout" ? (
        <div className="mm-card">
          <h3 className="mm-h">{t("mm.round1")}</h3>
          <ul className="mm-matches">
            {draw.matches.map((m) => {
              const bye = m.a === null || m.b === null;
              return (
                <li key={m.no} className={`mm-match mm-ko${bye ? " mm-bye" : ""}`}>
                  <span className="mm-round">#{m.no}</span>
                  <span className="mm-vs">
                    <span>{m.a === null ? t("mm.bye") : <>{name(m.a)} <SeedBadge seed={seedOf(m.a)} /></>}</span>
                    <em>vs</em>
                    <span>{m.b === null ? t("mm.bye") : <>{name(m.b)} <SeedBadge seed={seedOf(m.b)} /></>}</span>
                  </span>
                  <span className="mm-when">
                    {bye ? (
                      <span className="mm-bye-note">{t("mm.byeNote")}</span>
                    ) : (
                      <>
                        {m.time ? <span className="mm-time">{m.time}</span> : null}
                        <ScoreLink table={m.table} />
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          {draw.rounds > 1 ? (
            <>
              <h4 className="mm-sub">{t("mm.nextRounds")}</h4>
              <ol className="mm-rounds">
                {Array.from({ length: draw.rounds - 1 }, (_, i) => {
                  const left = draw.size / 2 ** (i + 2);
                  const label = left === 1 ? t("mm.final") : left === 2 ? t("mm.semi") : left === 4 ? t("mm.quarter") : t("mm.roundOf", { n: left * 2 });
                  return (
                    <li key={i}>
                      <strong>{label}</strong> <span>{t("mm.winnersOf", { n: left * 2 })}</span>
                    </li>
                  );
                })}
              </ol>
            </>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

// ---------- shared directory tab ----------

function DirectoryTab({ store, event, onAdd }: { store: Store; event: ManagedEvent; onAdd: (id: string) => void }) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const q = norm(query);
  const list = (q ? store.players.filter((p) => norm(p.name).includes(q) || norm(p.ptm).includes(q) || norm(p.region).includes(q)) : store.players)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "id"));
  const inEvent = new Set(event.entries.map((x) => x.playerId));
  const eventsOf = (id: string) => store.events.filter((e) => e.entries.some((x) => x.playerId === id));
  const ptms = new Set(store.players.map((p) => norm(p.ptm)).filter(Boolean)).size;
  const regions = new Set(store.players.map((p) => norm(p.region)).filter(Boolean)).size;

  return (
    <div className="mm-card">
      <h2 className="mm-h">{t("mm.dirTitle")}</h2>
      <p className="mm-hint">{t("mm.dirHint")}</p>
      <p className="mm-stats">
        <span>
          <strong>{store.players.length}</strong> {t("mm.dirPlayers")}
        </span>
        <span>
          <strong>{ptms}</strong> PTM
        </span>
        <span>
          <strong>{regions}</strong> {t("mm.dirRegions")}
        </span>
        <span>
          <strong>{store.events.length}</strong> event
        </span>
      </p>
      <label className="mm-field">
        <span className="sr">{t("mm.searchLabel")}</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("mm.searchPh")} />
      </label>
      {store.players.length === 0 ? (
        <p className="mm-empty">{t("mm.directoryEmpty")}</p>
      ) : list.length === 0 ? (
        <p className="mm-empty">{t("mm.noMatch")}</p>
      ) : (
        <ul className="mm-list">
          {list.map((p) => {
            const evs = eventsOf(p.id);
            return (
              <li key={p.id} className="mm-row">
                <div className="mm-row-main">
                  <strong>
                    {p.name} <ExampleTag show={p.example} />
                  </strong>
                  <PlayerMeta p={p} />
                  <span className="mm-evs">
                    {evs.length === 0
                      ? t("mm.dirNoEvent")
                      : evs.map((e) => (
                          <span key={e.id} className="mm-evchip">
                            {e.settings.name.trim() || t("mm.untitled")}
                          </span>
                        ))}
                  </span>
                </div>
                {inEvent.has(p.id) ? (
                  <span className="mm-in">{t("mm.inEvent")}</span>
                ) : (
                  <button type="button" className="mm-btn mm-btn-small" onClick={() => onAdd(p.id)} aria-label={t("mm.addAria", { name: p.name })}>
                    + {t("mm.add")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
