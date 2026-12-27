"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { isRefereeScoreboardEnabled } from "@/lib/flags";
import { LANG_STORAGE_KEY, type MessageKey } from "@/lib/i18n";
import {
  IMPORT_MAX_ROWS,
  downloadTemplate,
  parseDelimited,
  readImportFile,
  tableToRows,
  type ImportRow,
} from "@/lib/player-import";
import {
  DEFAULT_SETTINGS,
  EXAMPLE_DIVISIONS,
  EXAMPLE_PLAYERS,
  MAX_TABLES,
  activeDivision,
  emptyStore,
  findSamePlayer,
  loadStore,
  newId,
  norm,
  runDraw,
  scheduleEventDraws,
  saveStore,
  type Division,
  type DivisionRules,
  type Entry,
  type EventSettings,
  type ManagedEvent,
  type Player,
  type Store,
  newDivision,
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
  // Latest store, also updated right away on each change, so async work (file import) never saves a stale copy.
  const storeRef = useRef<Store | null>(null);
  storeRef.current = store;
  const [tab, setTab] = useState<Tab>("players");
  const [notice, setNotice] = useState<Notice>(null);
  const [namingEvent, setNamingEvent] = useState(false);
  const [newEventName, setNewEventName] = useState("");
  const [newEventNameError, setNewEventNameError] = useState("");
  const newEventNameRef = useRef<HTMLInputElement>(null);

  // Load after mount so the server-rendered HTML and the first client render match.
  useEffect(() => {
    const loaded = loadStore();
    if (loaded) {
      setStore(loaded);
      return;
    }
    // Name the first division in the page language.
    let lang = "id";
    try {
      lang = window.localStorage.getItem(LANG_STORAGE_KEY) ?? "id";
    } catch {
      lang = "id";
    }
    setStore(emptyStore(lang === "en" ? "Main Division" : "Divisi Utama"));
  }, []);

  useEffect(() => {
    if (namingEvent) newEventNameRef.current?.focus();
  }, [namingEvent]);

  useEffect(() => {
    if (!namingEvent) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNamingEvent(false);
        setNewEventName("");
        setNewEventNameError("");
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [namingEvent]);

  /** Applies a change and saves it. Returns false (and shows a warning) when saving failed. */
  const update = (fn: (s: Store) => Store): boolean => {
    const current = storeRef.current;
    if (!current) return false;
    const next = fn(current);
    const ok = saveStore(next);
    storeRef.current = next;
    setStore(next);
    if (!ok) setNotice({ text: t("mm.saveFailed"), tone: "warn" });
    return ok;
  };
  /** Shows a success notice only when the change was saved. */
  const done = (saved: boolean, text: string) => {
    if (saved) setNotice({ text, tone: "ok" });
  };

  const event = store?.events.find((e) => e.id === store.activeId) ?? store?.events[0];
  const division = event ? activeDivision(event) : undefined;
  const playersById = useMemo(() => new Map((store?.players ?? []).map((p) => [p.id, p])), [store]);

  if (!store || !event || !division) {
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

  /** Changes one division of the active event. */
  const patchDivision = (s: Store, divisionId: string, fn: (d: Division) => Division): Store =>
    // Changes to a division can drop its draw, so the remaining draws are packed again.
    patchEvent(s, event.id, (e) =>
      scheduleEventDraws({ ...e, divisions: e.divisions.map((d) => (d.id === divisionId ? fn(d) : d)) }),
    );

  const divisionName = (d: Division) => d.name.trim() || t("mm.defaultDivision");
  const totalEntries = event.divisions.reduce((n, d) => n + d.entries.length, 0);

  // ---------- participants ----------

  const addEntry = (s: Store, playerId: string): Store =>
    patchDivision(s, division.id, (d) =>
      d.entries.some((x) => x.playerId === playerId)
        ? d
        : { ...d, entries: [...d.entries, { playerId, category: d.name, seed: null }], draw: null },
    );

  /** Returns true when the player was added to the active division. */
  const registerNew = (form: { name: string; region: string; age: number; ptm: string }): boolean => {
    const existing = findSamePlayer(store.players, form);
    if (existing && division.entries.some((x) => x.playerId === existing.id)) {
      setNotice({ text: t("mm.alreadyInDivision", { name: existing.name, division: divisionName(division) }), tone: "warn" });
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
      return addEntry(withPlayer, player.id);
    });
    done(
      saved,
      existing
        ? t("mm.addedExisting", { name: player.name, division: divisionName(division) })
        : t("mm.registered", { name: player.name, division: divisionName(division) }),
    );
    return true;
  };

  const addFromDirectory = (playerId: string) => {
    const p = playersById.get(playerId);
    const saved = update((s) => addEntry(s, playerId));
    if (p) done(saved, t("mm.addedFromDirectory", { name: p.name, division: divisionName(division) }));
  };

  const removeEntry = (playerId: string) => {
    update((s) =>
      patchDivision(s, division.id, (d) => ({
        ...d,
        entries: renumber(d.entries.filter((x) => x.playerId !== playerId)),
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
      const divisions: Division[] = EXAMPLE_DIVISIONS.map((ex) => ({
        ...newDivision(ex.name, ex.rules),
        entries: ex.players.map((idx, i) => ({ playerId: ids[idx], category: ex.name, seed: i < ex.seeds ? i + 1 : null })),
      }));
      const settings: EventSettings = { ...event.settings, name: event.settings.name.trim() || t("mm.exampleEvent") };
      return {
        ...patchEvent(s, event.id, (e) => ({ ...e, settings, divisions, activeDivisionId: divisions[0].id, example: true })),
        players,
      };
    });
    done(saved, t("mm.exampleLoadedDivisions", { n: EXAMPLE_PLAYERS.length, d: EXAMPLE_DIVISIONS.length }));
  };

  const clearParticipants = () => {
    if (!window.confirm(t("mm.confirmClearDivision", { division: divisionName(division) }))) return;
    const saved = update((s) => patchDivision(s, division.id, (d) => ({ ...d, entries: [], draw: null })));
    done(saved, t("mm.clearedDivision", { division: divisionName(division) }));
  };

  // ---------- events ----------

  const switchEvent = (id: string) => {
    // Keep the save-failure warning when the switch could not be stored.
    if (update((s) => ({ ...s, activeId: id }))) setNotice(null);
  };

  const openNewEventForm = () => {
    setNamingEvent(true);
    setNewEventName("");
    setNewEventNameError("");
  };

  const cancelNewEvent = () => {
    setNamingEvent(false);
    setNewEventName("");
    setNewEventNameError("");
  };

  const createNamedEvent = () => {
    const name = newEventName.trim();
    if (!name) {
      setNewEventNameError(t("mm.eventNameRequired"));
      newEventNameRef.current?.focus();
      return;
    }
    const dv = newDivision(t("mm.defaultDivision"));
    const ev: ManagedEvent = {
      id: newId("ev"),
      settings: { ...DEFAULT_SETTINGS, name },
      divisions: [dv],
      activeDivisionId: dv.id,
    };
    const saved = update((s) => ({ ...s, events: [...s.events, ev], activeId: ev.id }));
    setNamingEvent(false);
    setNewEventName("");
    setNewEventNameError("");
    setTab("settings");
    done(saved, t("mm.eventCreated"));
  };

  const duplicateEvent = () => {
    // Copy every division with its rules; participants and draws start empty.
    const divisions: Division[] = event.divisions.map((d) => newDivision(d.name, d.rules));
    const activeIdx = Math.max(0, event.divisions.findIndex((d) => d.id === division.id));
    const ev: ManagedEvent = {
      id: newId("ev"),
      settings: { ...event.settings, name: t("mm.copyName", { name: eventName(event) }) },
      divisions,
      activeDivisionId: divisions[activeIdx].id,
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
        // Schedule changes affect the generated times and tables of every division's draw.
        const drawAffected =
          e.settings.tables !== settings.tables || e.settings.startTime !== settings.startTime || e.settings.endTime !== settings.endTime;
        return { ...e, settings, divisions: drawAffected ? e.divisions.map((d) => ({ ...d, draw: null })) : e.divisions };
      }),
    );
    done(saved, t("mm.settingsSaved"));
  };

  /** Switches tab while keeping the active division, and scrolls back to the tab bar. */
  const goTab = (next: Tab) => {
    setTab(next);
    document.getElementById("mm-tab-" + next)?.scrollIntoView({ block: "nearest", inline: "center" });
    window.scrollTo({ top: 0 });
  };


  // ---------- Excel / CSV import ----------

  /**
   * Adds imported rows to the active event. A row goes to the division named in its Divisi column
   * (created when new), or to the active division when that column is empty.
   */
  const importRows = (rows: ImportRow[], tooManyRows: boolean): ImportReport => {
    const report: ImportReport = { added: 0, duplicates: 0, skipped: [], created: [], byDivision: [], saved: true, tooManyRows };
    if (!store || rows.length === 0) return report;
    const defaultLabel = t("mm.defaultDivision");
    const labelOf = (d: Division) => norm(d.name.trim() || defaultLabel);
    const valid: { row: ImportRow; age: number; division: string }[] = [];
    for (const row of rows) {
      const name = row.name.trim();
      if (!name) {
        report.skipped.push({ row: row.row, reason: t("mm.imp.errName") });
        continue;
      }
      const ageText = row.age.trim().replace(/\s*(th|thn|tahun|yo|y)$/i, "");
      const age = Number(ageText.replace(",", "."));
      if (!ageText || !Number.isInteger(age) || age < 4 || age > 99) {
        report.skipped.push({ row: row.row, reason: t("mm.imp.errAge", { name }) });
        continue;
      }
      valid.push({ row: { ...row, name }, age, division: row.division.trim().replace(/\s+/g, " ").slice(0, 40) });
    }
    if (valid.length === 0) return report;

    const counts = new Map<string, { name: string; n: number }>();
    const saved = update((s) => {
      const ev = s.events.find((e) => e.id === s.activeId);
      if (!ev) return s;
      let players = [...s.players];
      let divisions = ev.divisions.map((d) => ({ ...d, entries: [...d.entries] }));
      const activeId = activeDivision(ev).id;
      const touched = new Set<string>();
      for (const v of valid) {
        let target = v.division ? divisions.find((d) => labelOf(d) === norm(v.division)) : divisions.find((d) => d.id === activeId);
        if (!target && v.division) {
          target = newDivision(v.division);
          divisions = [...divisions, target];
          report.created.push(target.name);
        }
        if (!target) target = divisions[0];
        const targetId = target.id;
        const form = { name: v.row.name, region: v.row.region.trim(), ptm: v.row.ptm.trim() };
        let player = findSamePlayer(players, form);
        if (!player) {
          player = { id: newId("p"), name: form.name, region: form.region, age: v.age, ptm: form.ptm };
          players = [...players, player];
        }
        const playerId = player.id;
        const current = divisions.find((d) => d.id === targetId) as Division;
        if (current.entries.some((x) => x.playerId === playerId)) {
          report.duplicates++;
          continue;
        }
        divisions = divisions.map((d) =>
          d.id === targetId ? { ...d, entries: [...d.entries, { playerId, category: d.name, seed: null }], draw: null } : d,
        );
        touched.add(targetId);
        report.added++;
        const c = counts.get(targetId) ?? { name: current.name.trim() || defaultLabel, n: 0 };
        counts.set(targetId, { ...c, n: c.n + 1 });
      }
      report.byDivision = Array.from(counts.values());
      if (touched.size === 0 && report.created.length === 0) return s;
      return patchEvent({ ...s, players }, ev.id, (e) => scheduleEventDraws({ ...e, divisions }));
    });
    report.saved = saved;
    return report;
  };

  // ---------- divisions ----------

  const selectDivision = (id: string) => {
    if (id === division.id) return;
    if (update((s) => patchEvent(s, event.id, (e) => ({ ...e, activeDivisionId: id })))) setNotice(null);
  };

  /** Adds a division by name. Returns an error key text, or null on success. */
  const addDivision = (raw: string): boolean => {
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name) {
      setNotice({ text: t("mm.dv.errEmpty"), tone: "warn" });
      return false;
    }
    if (event.divisions.some((d) => norm(d.name || t("mm.defaultDivision")) === norm(name))) {
      setNotice({ text: t("mm.dv.errDuplicate", { name }), tone: "warn" });
      return false;
    }
    // A single unnamed division (fresh event or migrated event without a division name) takes the typed name.
    // A single untouched default division (unnamed, or still carrying the default name, with no participants)
    // takes the typed name instead of leaving an empty extra division behind.
    const only = event.divisions[0];
    const defaultNames = [norm(t("mm.defaultDivision")), "divisi utama", "main division"];
    const unnamedOnly =
      event.divisions.length === 1 && only.entries.length === 0 && (!only.name.trim() || defaultNames.includes(norm(only.name)));
    const saved = update((s) =>
      patchEvent(s, event.id, (e) => {
        if (unnamedOnly) {
          const d = { ...e.divisions[0], name };
          return { ...e, divisions: [d], activeDivisionId: d.id };
        }
        const d = newDivision(name, activeDivision(e).rules);
        return { ...e, divisions: [...e.divisions, d], activeDivisionId: d.id };
      }),
    );
    done(saved, t("mm.dv.added", { name }));
    return true;
  };

  const renameDivision = (name: string) => {
    update((s) => patchDivision(s, division.id, (d) => ({ ...d, name })));
  };

  const setRules = (patch: Partial<DivisionRules>) => {
    update((s) =>
      patchDivision(s, division.id, (d) => {
        const rules = { ...d.rules, ...patch };
        const drawAffected = rules.format !== d.rules.format || rules.poolSize !== d.rules.poolSize;
        return { ...d, rules, draw: drawAffected ? null : d.draw };
      }),
    );
  };

  const removeDivision = () => {
    if (event.divisions.length < 2) return;
    if (!window.confirm(t("mm.dv.confirmRemove", { name: divisionName(division), n: division.entries.length }))) return;
    const saved = update((s) =>
      patchEvent(s, event.id, (e) => {
        const divisions = e.divisions.filter((d) => d.id !== division.id);
        return scheduleEventDraws({ ...e, divisions, activeDivisionId: divisions[0].id });
      }),
    );
    done(saved, t("mm.dv.removed", { name: divisionName(division) }));
  };

  // ---------- seeding ----------

  const toggleSeed = (playerId: string) => {
    update((s) =>
      patchDivision(s, division.id, (e) => {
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
      patchDivision(s, division.id, (e) => {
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
    update((s) => patchDivision(s, division.id, (e) => ({ ...e, entries: e.entries.map((x) => ({ ...x, seed: null })), draw: null })));
  };

  // ---------- draw ----------

  const doDraw = () => {
    const draw = runDraw(event, division, store.players);
    if (!draw) {
      setNotice({ text: t("mm.needTwo"), tone: "warn" });
      return;
    }
    const saved = update((s) =>
      patchEvent(s, event.id, (e) =>
        scheduleEventDraws({ ...e, divisions: e.divisions.map((d) => (d.id === division.id ? { ...d, draw } : d)) }),
      ),
    );
    done(saved, division.draw ? t("mm.redrawn") : t("mm.drawn"));
  };

  const seedOf = (playerId: string) => division.entries.find((x) => x.playerId === playerId)?.seed ?? null;
  const seedCount = division.entries.filter((x) => x.seed !== null).length;

  return (
    <main className="mm">
      <header className="mm-head">
        <div className="wrap">
          <p className="mm-kicker">
            <span className="mm-trial">{t("mm.trial")}</span>
          </p>
          <h1 className="mm-title">{t("mm.title")}</h1>
          <p className="mm-lead">{t("mm.lead")}</p>

          <div className={namingEvent ? "mm-eventbar mm-eventbar-naming" : "mm-eventbar"}>
            <label className="mm-field mm-eventpick">
              <span>{t("mm.activeEvent")}</span>
              <select value={event.id} onChange={(e) => switchEvent(e.target.value)}>
                {store.events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {eventName(e)}
                    {e.divisions.length > 1 ? ` · ${t("mm.dv.count", { n: e.divisions.length })}` : e.divisions[0].name ? ` · ${e.divisions[0].name}` : ""}
                  </option>
                ))}
              </select>
            </label>
            {namingEvent ? (
              <form
                className="mm-newevent"
                onSubmit={(e) => {
                  e.preventDefault();
                  createNamedEvent();
                }}
              >
                <label className="mm-field">
                  <span>{t("mm.s.name")}</span>
                  <input
                    ref={newEventNameRef}
                    value={newEventName}
                    onChange={(e) => {
                      setNewEventName(e.target.value);
                      if (newEventNameError) setNewEventNameError("");
                    }}
                    placeholder={t("mm.newEventPh")}
                    autoComplete="off"
                    maxLength={80}
                    enterKeyHint="done"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !newEventName.trim()) {
                        e.preventDefault();
                        setNewEventNameError(t("mm.eventNameRequired"));
                      }
                    }}
                    aria-invalid={newEventNameError ? true : undefined}
                    aria-describedby={newEventNameError ? "mm-newevent-error" : undefined}
                  />
                </label>
                {newEventNameError ? (
                  <p className="mm-error" id="mm-newevent-error" role="alert">
                    {newEventNameError}
                  </p>
                ) : null}
                <div className="mm-eventbtns">
                  <button type="submit" className="mm-btn mm-btn-primary" disabled={!newEventName.trim()}>
                    {t("mm.createEvent")}
                  </button>
                  <button type="button" className="mm-btn mm-btn-ghost" onClick={cancelNewEvent}>
                    {t("mm.cancel")}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mm-eventbtns">
                <button type="button" className="mm-btn mm-btn-ghost" onClick={openNewEventForm}>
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
            )}
          </div>
          <p className="mm-summary">
            <span>{t("mm.dv.count", { n: event.divisions.length })}</span>
            <span>
              {divisionName(division)}: {division.rules.format === "pool" ? t("mm.format.pool") : t("mm.format.knockout")}
            </span>
            {division.rules.format === "pool" ? <span>{t("mm.sum.pool", { size: division.rules.poolSize, adv: division.rules.advance })}</span> : null}
            <span>{t("mm.sum.tables", { n: event.settings.tables })}</span>
            <span>
              {event.settings.startTime}–{event.settings.endTime}
            </span>
            <span>{divisionName(division)} · {t("mm.sum.players", { n: division.entries.length })}</span>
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
              {x.id === "players" ? <small>{totalEntries}</small> : null}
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

        {tab !== "directory" ? (
          <DivisionBar
            event={event}
            division={division}
            divisionName={divisionName}
            onSelect={selectDivision}
            onAdd={addDivision}
            editable={tab === "settings"}
          />
        ) : null}

        <section role="tabpanel" id={`mm-panel-${tab}`} aria-labelledby={`mm-tab-${tab}`} className="mm-panel">
          {tab === "players" ? (
            <PlayersTab
              store={store}
              division={division}
              divisionLabel={divisionName(division)}
              playersById={playersById}
              onRegister={registerNew}
              onAddFromDirectory={addFromDirectory}
              onRemove={removeEntry}
              onLoadExample={loadExample}
              onClear={clearParticipants}
              onGo={goTab}
              onImport={importRows}
              lang={lang}
            />
          ) : null}
          {tab === "settings" ? (
            <SettingsTab
              key={event.id}
              event={event}
              division={division}
              divisionLabel={divisionName(division)}
              canRemove={event.divisions.length > 1}
              onSave={saveSettings}
              onDuplicate={duplicateEvent}
              onRules={setRules}
              onRename={renameDivision}
              onRemoveDivision={removeDivision}
              playersById={playersById}
              onGo={goTab}
              divisionTaken={(name) =>
                event.divisions.some((d) => d.id !== division.id && norm(d.name || t("mm.defaultDivision")) === norm(name || t("mm.defaultDivision")))
              }
            />
          ) : null}
          {tab === "seeds" ? (
            <SeedsTab division={division} playersById={playersById} onToggle={toggleSeed} onMove={moveSeed} onClear={clearSeeds} onNext={() => setTab("draw")} />
          ) : null}
          {tab === "draw" ? <DrawTab division={division} divisionLabel={divisionName(division)} playersById={playersById} seedOf={seedOf} onDraw={doDraw} lang={lang} /> : null}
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
  division,
  divisionLabel,
  playersById,
  onRegister,
  onAddFromDirectory,
  onRemove,
  onLoadExample,
  onClear,
  onGo,
  onImport,
  lang,
}: {
  store: Store;
  division: Division;
  divisionLabel: string;
  playersById: Map<string, Player>;
  onRegister: (f: { name: string; region: string; age: number; ptm: string }) => boolean;
  onAddFromDirectory: (id: string) => void;
  onRemove: (id: string) => void;
  onLoadExample: () => void;
  onClear: () => void;
  onGo: (tab: Tab) => void;
  onImport: (rows: ImportRow[], tooManyRows: boolean) => ImportReport;
  lang: string;
}) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [age, setAge] = useState("");
  const [ptm, setPtm] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  const inEvent = new Set(division.entries.map((x) => x.playerId));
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
    if (!onRegister({ name, region, age: ageNum, ptm })) return;
    setName("");
    setAge("");
  };

  return (
    <>
      <div className="mm-actions">
        <button type="button" className="mm-btn mm-btn-primary" onClick={onLoadExample}>
          {t("mm.loadExample")}
        </button>
        <button type="button" className="mm-btn mm-btn-outline" onClick={onClear} disabled={division.entries.length === 0}>
          {t("mm.clearParticipants")}
        </button>
      </div>

      <form className="mm-card" onSubmit={submit} noValidate>
        <h2 className="mm-h">{t("mm.formTitle")}</h2>
        <p className="mm-hint">{t("mm.formHint")}</p>
        <p className="mm-target">
          {t("mm.dv.registerInto")} <strong>{divisionLabel}</strong>
        </p>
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
            <input value={divisionLabel} readOnly aria-readonly="true" className="mm-readonly" tabIndex={-1} />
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

      <ImportCard divisionLabel={divisionLabel} onImport={onImport} lang={lang} />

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
          {t("mm.divisionListTitle", { division: divisionLabel })} <span className="mm-count">{division.entries.length}</span>
        </h2>
        {division.entries.length === 0 ? (
          <p className="mm-empty">{t("mm.divisionEmpty")}</p>
        ) : (
          <ol className="mm-list">
            {division.entries.map((x, i) => {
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
                  </div>
                  <button type="button" className="mm-x" onClick={() => onRemove(x.playerId)} aria-label={t("mm.removeAria", { name: p.name })}>
                    ✕
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        <div className="mm-flow" data-flow="players">
          <p className="mm-flow-label">{t("mm.flow.next")}</p>
          <div className="mm-flow-btns">
            <button type="button" className="mm-btn mm-btn-primary" onClick={() => onGo("seeds")}>
              {t("mm.flow.toSeeds")} →
            </button>
            <button type="button" className="mm-btn mm-btn-outline" onClick={() => onGo("draw")}>
              {t("mm.flow.toDraw")} →
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

type ImportReport = {
  added: number;
  duplicates: number;
  skipped: { row: number; reason: string }[];
  created: string[];
  byDivision: { name: string; n: number }[];
  saved: boolean;
  tooManyRows: boolean;
};

// ---------- Excel / CSV import card ----------

function ImportCard({
  divisionLabel,
  onImport,
  lang,
}: {
  divisionLabel: string;
  onImport: (rows: ImportRow[], tooManyRows: boolean) => ImportReport;
  lang: string;
}) {
  const { t } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<(ImportReport & { source: string }) | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [paste, setPaste] = useState("");

  const run = (table: unknown[][], source: string) => {
    const parsed = tableToRows(table);
    if (parsed.rows.length === 0) {
      setReport(null);
      setError(t("mm.imp.errEmpty"));
      return;
    }
    setError("");
    setReport({ ...onImport(parsed.rows, parsed.tooManyRows), source });
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError("");
    const res = await readImportFile(file);
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
    if (!res.ok) {
      setReport(null);
      setError(res.reason === "tooLarge" ? t("mm.imp.errTooLarge") : res.reason === "unsupported" ? t("mm.imp.errType") : t("mm.imp.errRead", { file: file.name }));
      return;
    }
    run(res.table, file.name);
  };

  const onPaste = () => {
    if (!paste.trim()) {
      setReport(null);
      setError(t("mm.imp.errEmpty"));
      return;
    }
    run(parseDelimited(paste), t("mm.imp.pasteSource"));
  };

  const onTemplate = async () => {
    setError("");
    try {
      const headers = [t("mm.f.name"), t("mm.f.region"), t("mm.f.age"), t("mm.f.ptm"), t("mm.imp.colDivision")];
      const examples: (string | number)[][] =
        lang === "en"
          ? [
              ["Andi Pratama", "Bandung City", 24, "Garuda TT Club", "Executive Class"],
              ["Budi Santoso", "Surabaya City", 27, "East Star TT Club", "Open"],
              ["Citra Lestari", "Semarang City", 14, "Semarang Eagle TT Club", "U-15"],
            ]
          : [
              ["Andi Pratama", "Kota Bandung", 24, "PTM Garuda Bandung", "Kelas Executive"],
              ["Budi Santoso", "Kota Surabaya", 27, "PTM Bintang Timur", "Umum"],
              ["Citra Lestari", "Kota Semarang", 14, "PTM Rajawali Semarang", "U-15"],
            ];
      await downloadTemplate(headers, examples, lang === "en" ? "player-import-template.xlsx" : "template-impor-pemain.xlsx");
    } catch {
      setError(t("mm.imp.errTemplate"));
    }
  };

  return (
    <div className="mm-card mm-import" data-import="card">
      <h2 className="mm-h">{t("mm.imp.title")}</h2>
      <p className="mm-hint">{t("mm.imp.hint", { division: divisionLabel })}</p>
      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
        className="mm-import-file"
        aria-label={t("mm.imp.pick")}
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      <div className="mm-import-btns">
        <button type="button" className="mm-btn mm-btn-primary mm-block" disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? t("mm.imp.reading") : t("mm.imp.pick")}
        </button>
        <button type="button" className="mm-btn mm-btn-outline mm-block" onClick={onTemplate}>
          ↓ {t("mm.imp.template")}
        </button>
      </div>
      <p className="mm-hint mm-import-cols">{t("mm.imp.columns")}</p>

      <button type="button" className="mm-link mm-import-toggle" aria-expanded={pasteOpen} onClick={() => setPasteOpen((v) => !v)}>
        {pasteOpen ? "▾" : "▸"} {t("mm.imp.pasteToggle")}
      </button>
      {pasteOpen ? (
        <div className="mm-import-paste">
          <label className="mm-field">
            <span className="sr">{t("mm.imp.pasteToggle")}</span>
            <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={5} placeholder={t("mm.imp.pastePh")} />
          </label>
          <button type="button" className="mm-btn mm-btn-outline mm-block" onClick={onPaste}>
            {t("mm.imp.pasteRun")}
          </button>
        </div>
      ) : null}

      {error ? (
        <p className="mm-error" role="alert">
          {error}
        </p>
      ) : null}

      {report ? (
        <div className={`mm-import-result${report.saved ? "" : " mm-import-failed"}`} role="status" data-import="result">
          <h3 className="mm-sub">
            {t("mm.imp.resultTitle")} · {report.source}
          </h3>
          {!report.saved ? <p className="mm-error">{t("mm.imp.notSaved")}</p> : null}
          <ul className="mm-import-stats">
            <li>
              <strong>{report.added}</strong> {t("mm.imp.added")}
            </li>
            <li>
              <strong>{report.duplicates}</strong> {t("mm.imp.duplicates")}
            </li>
            <li>
              <strong>{report.skipped.length}</strong> {t("mm.imp.skipped")}
            </li>
          </ul>
          {report.byDivision.length > 0 ? (
            <p className="mm-hint">{report.byDivision.map((d) => `${d.name}: +${d.n}`).join(" · ")}</p>
          ) : null}
          {report.created.length > 0 ? <p className="mm-hint">{t("mm.imp.created", { list: report.created.join(", ") })}</p> : null}
          {report.tooManyRows ? <p className="mm-error">{t("mm.imp.tooManyRows", { n: IMPORT_MAX_ROWS })}</p> : null}
          {report.skipped.length > 0 ? (
            <ul className="mm-import-skipped">
              {report.skipped.slice(0, 20).map((x) => (
                <li key={x.row}>{t("mm.imp.row", { n: x.row, reason: x.reason })}</li>
              ))}
              {report.skipped.length > 20 ? <li>{t("mm.imp.moreSkipped", { n: report.skipped.length - 20 })}</li> : null}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// ---------- division chips ----------

function DivisionBar({
  event,
  division,
  divisionName,
  onSelect,
  onAdd,
  editable,
}: {
  event: ManagedEvent;
  division: Division;
  divisionName: (d: Division) => string;
  onSelect: (id: string) => void;
  onAdd: (name: string) => boolean;
  /** Settings tab: shows the add field. */
  editable: boolean;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("");
  const submit = () => {
    if (onAdd(draft)) setDraft("");
  };
  const summary = (d: Division) =>
    d.rules.format === "knockout" ? t("mm.dv.badgeKo") : t("mm.dv.badgePool", { size: d.rules.poolSize, adv: d.rules.advance });
  return (
    <div className="mm-dvbar">
      <div className="mm-dvbar-head">
        <span className="mm-dvbar-title">{t("mm.dv.title")}</span>
        <span className="mm-dvbar-active">
          {t("mm.dv.active")}: <strong>{divisionName(division)}</strong>
        </span>
      </div>
      <div className="mm-dvchips" role="group" aria-label={t("mm.dv.title")}>
        {event.divisions.map((d) => {
          const on = d.id === division.id;
          return (
            <button
              key={d.id}
              type="button"
              className={`mm-dvchip${on ? " on" : ""}`}
              aria-pressed={on}
              onClick={() => onSelect(d.id)}
              data-division={d.id}
            >
              <span className="mm-dvchip-name">{divisionName(d)}</span>
              <span className="mm-dvchip-meta">
                {summary(d)} · {t("mm.dv.players", { n: d.entries.length })}
              </span>
            </button>
          );
        })}
      </div>
      {editable ? (
        <form
          className="mm-dvadd"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label className="mm-field">
            <span className="sr">{t("mm.dv.addLabel")}</span>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={t("mm.dv.addPh")}
              autoComplete="off"
              maxLength={40}
              enterKeyHint="done"
            />
          </label>
          <button type="submit" className="mm-btn mm-btn-primary">
            + {t("mm.dv.add")}
          </button>
        </form>
      ) : null}
      {editable ? <p className="mm-hint">{t("mm.dv.addHint")}</p> : null}
    </div>
  );
}

// ---------- division player list in settings ----------

function DivisionPlayers({
  division,
  divisionLabel,
  playersById,
  onGo,
}: {
  division: Division;
  divisionLabel: string;
  playersById: Map<string, Player>;
  onGo: (tab: Tab) => void;
}) {
  const { t } = useI18n();
  const seeds = division.entries.filter((x) => x.seed !== null).length;
  return (
    <div className="mm-card mm-dvplayers" data-players-for={division.id}>
      <div className="mm-card-head">
        <h2 className="mm-h">
          {t("mm.flow.listTitle", { division: divisionLabel })} <span className="mm-count">{division.entries.length}</span>
        </h2>
      </div>
      <p className="mm-dvplayers-stats">
        <span>{t("mm.sum.players", { n: division.entries.length })}</span>
        <span>{t("mm.sum.seeds", { n: seeds })}</span>
      </p>
      {division.entries.length === 0 ? (
        <p className="mm-empty">{t("mm.flow.listEmpty", { division: divisionLabel })}</p>
      ) : (
        <ol className="mm-list mm-dvplayers-list">
          {division.entries.map((x, i) => {
            const pl = playersById.get(x.playerId);
            if (!pl) return null;
            return (
              <li key={x.playerId} className="mm-row">
                <span className="mm-no">{i + 1}</span>
                <div className="mm-row-main">
                  <strong>
                    {pl.name} <SeedBadge seed={x.seed} /> <ExampleTag show={pl.example} />
                  </strong>
                  <PlayerMeta p={pl} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <div className="mm-flow" data-flow="settings">
        <div className="mm-flow-btns mm-flow-btns-3">
          <button type="button" className="mm-btn mm-btn-primary" onClick={() => onGo("players")}>
            + {t("mm.flow.manage")}
          </button>
          <button type="button" className="mm-btn mm-btn-outline" onClick={() => onGo("seeds")}>
            {t("mm.flow.seeding")} →
          </button>
          <button type="button" className="mm-btn mm-btn-outline" onClick={() => onGo("draw")}>
            {t("mm.tab.draw")} →
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------- settings tab ----------

function SettingsTab({
  event,
  division,
  divisionLabel,
  canRemove,
  onSave,
  onDuplicate,
  onRules,
  onRename,
  onRemoveDivision,
  divisionTaken,
  playersById,
  onGo,
}: {
  event: ManagedEvent;
  division: Division;
  divisionLabel: string;
  canRemove: boolean;
  onSave: (s: EventSettings) => void;
  onDuplicate: () => void;
  onRules: (patch: Partial<DivisionRules>) => void;
  onRename: (name: string) => void;
  onRemoveDivision: () => void;
  divisionTaken: (name: string) => boolean;
  playersById: Map<string, Player>;
  onGo: (tab: Tab) => void;
}) {
  const { t } = useI18n();
  const [s, setS] = useState<EventSettings>(event.settings);
  const set = <K extends keyof EventSettings>(k: K, v: EventSettings[K]) => setS((prev) => ({ ...prev, [k]: v }));
  const dirty = JSON.stringify(s) !== JSON.stringify(event.settings);
  const [nameDraft, setNameDraft] = useState(division.name);
  const [nameError, setNameError] = useState("");
  // Follow the selected division when the chip changes.
  useEffect(() => {
    setNameDraft(division.name);
    setNameError("");
  }, [division.id, division.name]);
  const r = division.rules;

  const commitName = () => {
    const name = nameDraft.trim().replace(/\s+/g, " ");
    if (divisionTaken(name)) {
      setNameError(t("mm.dv.errDuplicate", { name: name || t("mm.defaultDivision") }));
      return;
    }
    setNameError("");
    if (name !== division.name) onRename(name);
  };

  return (
    <>
      <div className="mm-card mm-dvrules" data-rules-for={division.id}>
        <div className="mm-card-head">
          <h2 className="mm-h">
            {t("mm.dv.rulesTitle")} · {divisionLabel}
          </h2>
          {canRemove ? (
            <button type="button" className="mm-link mm-link-danger" onClick={onRemoveDivision}>
              {t("mm.dv.remove")}
            </button>
          ) : null}
        </div>
        <p className="mm-hint">{t("mm.dv.rulesHint")}</p>
        <div className="mm-form">
          <label className="mm-field mm-span2">
            <span>{t("mm.dv.name")}</span>
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitName();
                }
              }}
              placeholder={t("mm.defaultDivision")}
              maxLength={40}
              autoComplete="off"
            />
          </label>
          {nameError ? (
            <p className="mm-error mm-span2" role="alert">
              {nameError}
            </p>
          ) : null}

          <fieldset className="mm-field mm-span2 mm-choice">
            <legend>{t("mm.s.format")}</legend>
            <div className="mm-seg">
              {(["pool", "knockout"] as const).map((f) => (
                <button key={f} type="button" aria-pressed={r.format === f} className={r.format === f ? "on" : undefined} onClick={() => onRules({ format: f })}>
                  {f === "pool" ? t("mm.format.pool") : t("mm.format.knockout")}
                </button>
              ))}
            </div>
          </fieldset>

          {r.format === "pool" ? (
            <>
              <fieldset className="mm-field mm-choice">
                <legend>{t("mm.s.poolSize")}</legend>
                <div className="mm-seg">
                  {([3, 4, 5] as const).map((n) => (
                    <button key={n} type="button" aria-pressed={r.poolSize === n} className={r.poolSize === n ? "on" : undefined} onClick={() => onRules({ poolSize: n })}>
                      {n}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="mm-field mm-choice">
                <legend>{t("mm.s.advance")}</legend>
                <div className="mm-seg">
                  {([1, 2] as const).map((n) => (
                    <button key={n} type="button" aria-pressed={r.advance === n} className={r.advance === n ? "on" : undefined} onClick={() => onRules({ advance: n })}>
                      {n}
                    </button>
                  ))}
                </div>
              </fieldset>
            </>
          ) : null}
        </div>
        <p className="mm-drawn">{t("mm.dv.rulesSaved")}</p>
      </div>

      <DivisionPlayers division={division} divisionLabel={divisionLabel} playersById={playersById} onGo={onGo} />

      <form
        className="mm-card"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ ...s, name: s.name.trim() });
        }}
      >
        <h2 className="mm-h">{t("mm.settingsTitle")}</h2>
        <p className="mm-hint">{t("mm.settingsHint")}</p>
        <div className="mm-form">
          <label className="mm-field mm-span2">
            <span>{t("mm.s.name")}</span>
            <input value={s.name} onChange={(e) => set("name", e.target.value)} maxLength={80} />
          </label>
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
  division,
  playersById,
  onToggle,
  onMove,
  onClear,
  onNext,
}: {
  division: Division;
  playersById: Map<string, Player>;
  onToggle: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onClear: () => void;
  onNext: () => void;
}) {
  const { t } = useI18n();
  const seeds = division.entries.filter((x) => x.seed !== null).sort((a, b) => (a.seed ?? 0) - (b.seed ?? 0));
  const rest = division.entries.filter((x) => x.seed === null);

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
        <p className="mm-hint">{division.rules.format === "pool" ? t("mm.seedsHintPool") : t("mm.seedsHintKo")}</p>
        {division.entries.length === 0 ? <p className="mm-empty">{t("mm.divisionEmpty")}</p> : null}
        {seeds.length > 0 ? (
          <ol className="mm-list">{seeds.map((x, i) => row(x, i, true))}</ol>
        ) : division.entries.length > 0 ? (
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
      <div className="mm-flow" data-flow="seeds">
        <p className="mm-flow-label">{t("mm.flow.next")}</p>
        <button type="button" className="mm-btn mm-btn-primary mm-block" onClick={onNext}>
          {t("mm.flow.toDraw")} →
        </button>
      </div>
    </>
  );
}

// ---------- draw tab ----------

function ScoreLink({ table }: { table: number | null }) {
  const { t } = useI18n();
  if (table === null) return null;
  if (table > SCORE_TABLES || !isRefereeScoreboardEnabled()) {
    return <span className="mm-table">{t("mm.table", { n: table })}</span>;
  }
  return (
    <Link className="mm-table mm-table-link" href={`/meja/${table}/skor`} aria-label={t("mm.scoreAria", { n: table })}>
      {t("mm.table", { n: table })} <span aria-hidden="true">›</span>
    </Link>
  );
}

function DrawTab({
  division,
  divisionLabel,
  playersById,
  seedOf,
  onDraw,
  lang,
}: {
  division: Division;
  divisionLabel: string;
  playersById: Map<string, Player>;
  seedOf: (id: string) => number | null;
  onDraw: () => void;
  lang: "id" | "en";
}) {
  const { t } = useI18n();
  const draw = division.draw;
  const name = (id: string | null) => (id === null ? "" : playersById.get(id)?.name ?? "?");
  const enough = division.entries.length >= 2;
  const drawnAt = draw ? new Date(draw.at).toLocaleTimeString(lang === "en" ? "en-GB" : "id-ID", { hour: "2-digit", minute: "2-digit" }) : "";

  // A short pool cannot send more players on than it has opponents: at most size - 1 advance.
  const advanceIn = (pool: { players: string[] }) => Math.min(division.rules.advance, Math.max(0, pool.players.length - 1));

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
        <h2 className="mm-h">
          {t("mm.drawTitle")} · {divisionLabel}
        </h2>
        <p className="mm-hint">
          {division.rules.format === "pool"
            ? t("mm.drawHintPool", { size: division.rules.poolSize, adv: division.rules.advance })
            : t("mm.drawHintKo")}
        </p>
        <button type="button" className="mm-btn mm-btn-primary mm-block mm-drawbtn" onClick={onDraw} disabled={!enough}>
          {draw ? t("mm.redraw") : t("mm.drawNow")}
        </button>
        {!enough ? <p className="mm-empty">{t("mm.needTwo")}</p> : null}
        {draw ? (
          <p className="mm-drawn">
            {t("mm.drawnAt", { time: drawnAt })} · {t("mm.sum.players", { n: division.entries.length })}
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
  const division = activeDivision(event);
  const inEvent = new Set(division.entries.map((x) => x.playerId));
  const eventsOf = (id: string) => store.events.filter((e) => e.divisions.some((d) => d.entries.some((x) => x.playerId === id)));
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
