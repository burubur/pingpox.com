// Match management trial (/kelola): events, participant registration, shared player directory,
// seeding and the draw. Everything is stored in this browser's localStorage only (trial data).

export type Player = {
  id: string;
  name: string;
  /** Kota / kabupaten. */
  region: string;
  age: number;
  /** PTM / klub. */
  ptm: string;
  example?: boolean;
};

export type Entry = {
  playerId: string;
  category: string;
  /** Seed number (1 = top seed) or null when unseeded. */
  seed: number | null;
};

export type Format = "pool" | "knockout";

/** Rules of one division / class. Divisions in the same event can differ. */
export type DivisionRules = {
  format: Format;
  poolSize: 3 | 4 | 5;
  advance: 1 | 2;
};

/** Event-wide settings: name, schedule window and tables. */
export type EventSettings = {
  name: string;
  startTime: string;
  endTime: string;
  tables: number;
};

/** One division / class of an event, with its own rules, participants, seeds and draw. */
export type Division = {
  id: string;
  name: string;
  rules: DivisionRules;
  entries: Entry[];
  draw: Draw | null;
};

export type PoolMatch = { round: number; a: string; b: string; table: number; time: string };

export type Pool = { name: string; players: string[]; matches: PoolMatch[] };

export type BracketMatch = { no: number; a: string | null; b: string | null; table: number | null; time: string };

export type Draw =
  | { kind: "pool"; at: number; pools: Pool[]; ptmClashes: number }
  | { kind: "knockout"; at: number; size: number; rounds: number; matches: BracketMatch[] };

export type ManagedEvent = {
  id: string;
  settings: EventSettings;
  divisions: Division[];
  activeDivisionId: string;
  example?: boolean;
};

export type Store = {
  version: 1;
  players: Player[];
  events: ManagedEvent[];
  activeId: string;
};

export const STORAGE_KEY = "pingpox:kelola:v1";
export const MAX_TABLES = 12;

export const DEFAULT_RULES: DivisionRules = { format: "pool", poolSize: 4, advance: 2 };

export const DEFAULT_SETTINGS: EventSettings = {
  name: "",
  startTime: "09:00",
  endTime: "17:00",
  tables: 4,
};

export function newDivision(name: string, rules: DivisionRules = DEFAULT_RULES): Division {
  return { id: newId("dv"), name, rules: { ...rules }, entries: [], draw: null };
}

/** The active division of an event (falls back to the first one). */
export function activeDivision(e: ManagedEvent): Division {
  return e.divisions.find((d) => d.id === e.activeDivisionId) ?? e.divisions[0];
}

/** Settings the draw functions read: event schedule plus the division's rules. */
export function drawSettings(e: ManagedEvent, d: Division): EventSettings & DivisionRules {
  return { ...e.settings, ...d.rules };
}

export function newId(prefix: string): string {
  return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

export function emptyStore(defaultDivisionName = ""): Store {
  const dv = newDivision(defaultDivisionName);
  const ev: ManagedEvent = { id: newId("ev"), settings: { ...DEFAULT_SETTINGS }, divisions: [dv], activeDivisionId: dv.id };
  return { version: 1, players: [], events: [ev], activeId: ev.id };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

function parseRules(v: unknown): DivisionRules {
  const s = isObj(v) ? v : {};
  const poolSize = num(s.poolSize, 4);
  const advance = num(s.advance, 2);
  return {
    format: s.format === "knockout" ? "knockout" : "pool",
    poolSize: poolSize === 3 || poolSize === 5 ? poolSize : 4,
    advance: advance === 1 ? 1 : 2,
  };
}

function parseSettings(v: unknown): EventSettings {
  const s = isObj(v) ? v : {};
  const tables = Math.round(num(s.tables, 4));
  return {
    name: str(s.name),
    startTime: /^\d{2}:\d{2}$/.test(str(s.startTime)) ? str(s.startTime) : "09:00",
    endTime: /^\d{2}:\d{2}$/.test(str(s.endTime)) ? str(s.endTime) : "17:00",
    tables: Math.min(MAX_TABLES, Math.max(1, tables)),
  };
}

function parseDraw(v: unknown, players: Set<string>): Draw | null {
  if (!isObj(v)) return null;
  const known = (id: unknown): id is string => typeof id === "string" && players.has(id);
  if (v.kind === "pool" && Array.isArray(v.pools)) {
    const pools: Pool[] = [];
    for (const p of v.pools) {
      if (!isObj(p) || !Array.isArray(p.players)) return null;
      const ids = p.players.filter(known);
      const matches: PoolMatch[] = Array.isArray(p.matches)
        ? p.matches
            .filter((m): m is Record<string, unknown> => isObj(m) && known(m.a) && known(m.b))
            .map((m) => ({ round: num(m.round, 1), a: m.a as string, b: m.b as string, table: num(m.table, 1), time: str(m.time) }))
        : [];
      pools.push({ name: str(p.name, "?"), players: ids, matches });
    }
    return { kind: "pool", at: num(v.at, 0), pools, ptmClashes: num(v.ptmClashes, 0) };
  }
  if (v.kind === "knockout" && Array.isArray(v.matches)) {
    const matches: BracketMatch[] = v.matches.filter(isObj).map((m, i) => ({
      no: num(m.no, i + 1),
      a: known(m.a) ? m.a : null,
      b: known(m.b) ? m.b : null,
      table: typeof m.table === "number" ? m.table : null,
      time: str(m.time),
    }));
    return { kind: "knockout", at: num(v.at, 0), size: num(v.size, 2), rounds: num(v.rounds, 1), matches };
  }
  return null;
}

/** Parses stored JSON. Returns null when it is unreadable, so the caller starts from an empty store. */
export function parseStore(raw: string | null): Store | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(v) || !Array.isArray(v.players) || !Array.isArray(v.events)) return null;
  const players: Player[] = v.players.filter(isObj).flatMap((p) =>
    typeof p.id === "string" && typeof p.name === "string"
      ? [{ id: p.id, name: p.name, region: str(p.region), age: num(p.age, 0), ptm: str(p.ptm), ...(p.example === true ? { example: true } : {}) }]
      : [],
  );
  const ids = new Set(players.map((p) => p.id));
  const events: ManagedEvent[] = v.events.filter(isObj).flatMap((e) => {
    if (typeof e.id !== "string") return [];
    const parseEntries = (raw: unknown): Entry[] =>
      Array.isArray(raw)
        ? raw
            .filter((x): x is Record<string, unknown> => isObj(x) && typeof x.playerId === "string" && ids.has(x.playerId))
            .map((x) => ({ playerId: x.playerId as string, category: str(x.category), seed: typeof x.seed === "number" && x.seed >= 1 ? x.seed : null }))
        : [];
    let divisions: Division[];
    if (Array.isArray(e.divisions)) {
      divisions = e.divisions.filter(isObj).map((d) => {
        const entries = parseEntries(d.entries);
        return {
          id: typeof d.id === "string" ? d.id : newId("dv"),
          name: str(d.name),
          rules: parseRules(d.rules),
          entries,
          draw: parseDraw(d.draw, new Set(entries.map((x) => x.playerId))),
        };
      });
      // Drop duplicate division ids.
      const seen = new Set<string>();
      divisions = divisions.filter((d) => (seen.has(d.id) ? false : (seen.add(d.id), true)));
    } else {
      // PR #45 format: one division per event, stored as settings.division, with event-level entries and draw.
      const legacy = isObj(e.settings) ? e.settings : {};
      const entries = parseEntries(e.entries);
      divisions = [
        {
          id: newId("dv"),
          name: str(legacy.division),
          rules: parseRules(legacy),
          entries,
          draw: parseDraw(e.draw, new Set(entries.map((x) => x.playerId))),
        },
      ];
    }
    if (divisions.length === 0) divisions = [newDivision("")];
    if (Array.isArray(e.divisions)) {
      // Draws saved before divisions shared the schedule are placed one division after another.
      const scheduled = scheduleEventDraws({ id: e.id, settings: parseSettings(e.settings), divisions, activeDivisionId: divisions[0].id });
      divisions = scheduled.divisions;
    }
    const activeDivisionId =
      typeof e.activeDivisionId === "string" && divisions.some((d) => d.id === e.activeDivisionId) ? e.activeDivisionId : divisions[0].id;
    return [{ id: e.id, settings: parseSettings(e.settings), divisions, activeDivisionId, ...(e.example === true ? { example: true } : {}) }];
  });
  if (events.length === 0) return null;
  const activeId = typeof v.activeId === "string" && events.some((e) => e.id === v.activeId) ? v.activeId : events[0].id;
  return { version: 1, players, events, activeId };
}

export function loadStore(): Store | null {
  try {
    return parseStore(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveStore(store: Store): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** A player already in the directory with the same name, PTM and wilayah (case-insensitive). */
export function findSamePlayer(players: Player[], p: { name: string; ptm: string; region: string }): Player | undefined {
  return players.find((x) => norm(x.name) === norm(p.name) && norm(x.ptm) === norm(p.ptm) && norm(x.region) === norm(p.region));
}

// ---------- example data ----------

export const EXAMPLE_PLAYERS: Omit<Player, "id">[] = [
  { name: "Rizky Pratama", region: "Kota Bandung", age: 24, ptm: "PTM Garuda Bandung" },
  { name: "Dimas Saputra", region: "Kota Surabaya", age: 27, ptm: "PTM Bintang Timur" },
  { name: "Fajar Nugroho", region: "Kota Semarang", age: 22, ptm: "PTM Rajawali Semarang" },
  { name: "Aldi Kurniawan", region: "Kota Malang", age: 19, ptm: "PTM Arema Pingpong" },
  { name: "Bayu Setiawan", region: "Kota Yogyakarta", age: 31, ptm: "PTM Mataram" },
  { name: "Hendra Wijaya", region: "Kota Bandung", age: 26, ptm: "PTM Garuda Bandung" },
  { name: "Ilham Ramadhan", region: "Kab. Bogor", age: 21, ptm: "PTM Pajajaran" },
  { name: "Yoga Permana", region: "Kota Surabaya", age: 29, ptm: "PTM Bintang Timur" },
  { name: "Satria Maulana", region: "Kota Medan", age: 23, ptm: "PTM Deli Serdang" },
  { name: "Reza Firmansyah", region: "Kota Semarang", age: 25, ptm: "PTM Rajawali Semarang" },
  { name: "Agus Salim", region: "Kota Makassar", age: 34, ptm: "PTM Losari" },
  { name: "Dedi Kurnia", region: "Kota Malang", age: 20, ptm: "PTM Arema Pingpong" },
  { name: "Farhan Hidayat", region: "Kab. Bogor", age: 28, ptm: "PTM Pajajaran" },
  { name: "Galih Prakoso", region: "Kota Yogyakarta", age: 18, ptm: "PTM Mataram" },
  { name: "Naufal Akbar", region: "Kota Bandung", age: 22, ptm: "PTM Garuda Bandung" },
  { name: "Wahyu Santoso", region: "Kota Medan", age: 30, ptm: "PTM Deli Serdang" },
];

export const EXAMPLE_SEEDS = 4;

/**
 * Example multi-division tournament: example player indexes (into EXAMPLE_PLAYERS) per division.
 * Players may enter more than one division, as in real tournaments.
 */
export const EXAMPLE_DIVISIONS: { name: string; rules: DivisionRules; players: number[]; seeds: number }[] = [
  { name: "Kelas Executive", rules: { format: "pool", poolSize: 4, advance: 2 }, players: [0, 1, 2, 4, 5, 7, 9, 10], seeds: 2 },
  { name: "Umum", rules: { format: "pool", poolSize: 4, advance: 1 }, players: [1, 3, 5, 6, 8, 9, 11, 12, 14, 15], seeds: 2 },
  { name: "U-15", rules: { format: "pool", poolSize: 3, advance: 2 }, players: [3, 6, 11, 13, 14, 0, 8], seeds: 2 },
];

// ---------- draw ----------

export type Rng = () => number;

export function shuffle<T>(arr: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Pool letter: 0 -> A, 25 -> Z, 26 -> AA. */
export function poolName(i: number): string {
  let s = "";
  let n = i;
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

function toMinutes(t: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function fmtMinutes(m: number): string {
  const x = ((m % 1440) + 1440) % 1440;
  return String(Math.floor(x / 60)).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0");
}

/**
 * Start time of each wave inside the event window. Waves are spread evenly from `start`, and the
 * last wave starts before `end`. When the window is too short for 15-minute slots, shorter slots
 * (down to 5 minutes) are used. Empty strings when the window is not valid.
 */
function waveTimes(waves: number, start: string, end: string): string[] {
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (s === null || e === null || e <= s) return Array(waves).fill("");
  const span = e - s;
  let step = Math.max(15, Math.floor(span / Math.max(1, waves) / 5) * 5);
  if (waves > 1 && s + (waves - 1) * step >= e) step = Math.max(5, Math.floor(span / waves / 5) * 5);
  return Array.from({ length: waves }, (_, w) => (s + w * step < e || w === 0 ? fmtMinutes(s + w * step) : ""));
}

type DrawPlayer = { id: string; seed: number | null; ptm: string };

/** Seeded players first (by seed), then the unseeded ones in random order. */
function orderForDraw(players: DrawPlayer[], rng: Rng): { seeded: DrawPlayer[]; unseeded: DrawPlayer[] } {
  const seeded = players.filter((p) => p.seed !== null).sort((a, b) => (a.seed ?? 0) - (b.seed ?? 0));
  const unseeded = shuffle(
    players.filter((p) => p.seed === null),
    rng,
  );
  return { seeded, unseeded };
}

/** Round-robin pairings with the circle method. Returns rounds of [a, b] pairs. */
export function roundRobin(ids: string[]): { round: number; a: string; b: string }[] {
  const list: (string | null)[] = [...ids];
  if (list.length < 2) return [];
  if (list.length % 2 === 1) list.push(null);
  const n = list.length;
  const out: { round: number; a: string; b: string }[] = [];
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (a !== null && b !== null) {
        // Alternate who is listed first so the top player is not always on the left.
        out.push(r % 2 === 0 || i > 0 ? { round: r + 1, a, b } : { round: r + 1, a: b, b: a });
      }
    }
    // Rotate all but the first position.
    const last = list.pop() as string | null;
    list.splice(1, 0, last);
  }
  return out;
}

/**
 * Pool draw. Number of pools = ceil(n / poolSize), sizes as even as possible.
 * Seeds are placed in snake order (1 -> A, 2 -> B, ... last pool, then back), so top seeds land in
 * different pools. Unseeded players go to the pool with room that has the fewest club mates,
 * then the fewest players. A repair pass then swaps unseeded players between pools while that
 * reduces same-PTM pairs.
 */
export function drawPools(players: DrawPlayer[], s: EventSettings & DivisionRules, rng: Rng = Math.random): Extract<Draw, { kind: "pool" }> {
  const n = players.length;
  const count = Math.max(1, Math.ceil(n / s.poolSize));
  const pools: string[][] = Array.from({ length: count }, () => []);
  const base = Math.floor(n / count);
  const extra = n % count;
  const capacity = pools.map((_, i) => base + (i < extra ? 1 : 0));
  const byId = new Map(players.map((p) => [p.id, p]));
  const { seeded, unseeded } = orderForDraw(players, rng);

  seeded.forEach((p, k) => {
    const cycle = Math.floor(k / count);
    const pos = k % count;
    let idx = cycle % 2 === 0 ? pos : count - 1 - pos;
    if (pools[idx].length >= capacity[idx]) idx = pools.findIndex((pool, i) => pool.length < capacity[i]);
    pools[idx].push(p.id);
  });

  for (const p of unseeded) {
    let best = -1;
    let bestKey: [number, number] | null = null;
    for (let i = 0; i < count; i++) {
      if (pools[i].length >= capacity[i]) continue;
      const mates = pools[i].filter((id) => p.ptm.trim() !== "" && norm(byId.get(id)?.ptm ?? "") === norm(p.ptm)).length;
      const key: [number, number] = [mates, pools[i].length];
      if (!bestKey || key[0] < bestKey[0] || (key[0] === bestKey[0] && key[1] < bestKey[1])) {
        best = i;
        bestKey = key;
      }
    }
    pools[best].push(p.id);
  }

  // Repair pass: seeds stay where the snake put them, but unseeded players may swap pools
  // when that lowers the number of same-PTM pairs and keeps pool sizes unchanged.
  const ptmOf = (id: string) => norm(byId.get(id)?.ptm ?? "");
  const clashScore = () => {
    let c = 0;
    for (const pool of pools) {
      const seen = new Map<string, number>();
      for (const id of pool) {
        const k = ptmOf(id);
        if (!k) continue;
        const n0 = seen.get(k) ?? 0;
        c += n0;
        seen.set(k, n0 + 1);
      }
    }
    return c;
  };
  const isSeeded = (id: string) => byId.get(id)?.seed != null;
  for (let pass = 0; pass < 20; pass++) {
    let improved = false;
    const before = clashScore();
    if (before === 0) break;
    outer: for (let i = 0; i < count; i++) {
      for (let a = 0; a < pools[i].length; a++) {
        if (isSeeded(pools[i][a])) continue;
        for (let j = i + 1; j < count; j++) {
          for (let b = 0; b < pools[j].length; b++) {
            if (isSeeded(pools[j][b])) continue;
            [pools[i][a], pools[j][b]] = [pools[j][b], pools[i][a]];
            if (clashScore() < before) {
              improved = true;
              break outer;
            }
            [pools[i][a], pools[j][b]] = [pools[j][b], pools[i][a]];
          }
        }
      }
    }
    if (!improved) break;
  }

  // Order inside a pool: seeds first, then the order they were drawn.
  const rank = (id: string) => byId.get(id)?.seed ?? Number.MAX_SAFE_INTEGER;
  let clashes = 0;
  const result: Pool[] = pools.map((ids, i) => {
    const sorted = [...ids].sort((a, b) => rank(a) - rank(b));
    const ptms = sorted.map((id) => norm(byId.get(id)?.ptm ?? "")).filter((x) => x !== "");
    clashes += ptms.length - new Set(ptms).size;
    return { name: poolName(i), players: sorted, matches: [] };
  });

  // Schedule round by round across pools: every pool plays its round 1 before round 2.
  const perPool = result.map((p) => roundRobin(p.players));
  const maxRound = Math.max(0, ...perPool.map((m) => m.reduce((x, y) => Math.max(x, y.round), 0)));
  const tables = Math.max(1, s.tables);
  // Each pool round starts on a new wave, so no player is booked twice at the same time and a
  // pool never plays its next round before the previous one is finished.
  const placed: { pool: number; round: number; a: string; b: string; wave: number; table: number }[] = [];
  let wave = 0;
  for (let r = 1; r <= maxRound; r++) {
    const roundMatches: { pool: number; a: string; b: string }[] = [];
    perPool.forEach((ms, pi) => ms.filter((m) => m.round === r).forEach((m) => roundMatches.push({ pool: pi, a: m.a, b: m.b })));
    roundMatches.forEach((m, i) => placed.push({ ...m, round: r, wave: wave + Math.floor(i / tables), table: (i % tables) + 1 }));
    if (roundMatches.length > 0) wave += Math.ceil(roundMatches.length / tables);
  }
  const times = waveTimes(wave, s.startTime, s.endTime);
  placed.forEach((m) => {
    result[m.pool].matches.push({ round: m.round, a: m.a, b: m.b, table: m.table, time: times[m.wave] ?? "" });
  });

  return { kind: "pool", at: Date.now(), pools: result, ptmClashes: clashes };
}

/** Standard bracket order of seed positions for a bracket of `size` (power of two). */
export function bracketOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    const next: number[] = [];
    for (const x of order) next.push(x, n + 1 - x);
    order = next;
  }
  return order;
}

/**
 * Knockout draw. Bracket size is the next power of two; byes go to the top seed positions.
 * Seeded players take seed positions 1..k; unseeded players fill the rest at random.
 */
export function drawKnockout(players: DrawPlayer[], s: EventSettings & DivisionRules, rng: Rng = Math.random): Extract<Draw, { kind: "knockout" }> {
  const n = players.length;
  let size = 2;
  while (size < n) size *= 2;
  const { seeded, unseeded } = orderForDraw(players, rng);
  const slots: (string | null)[] = Array(size).fill(null);
  [...seeded, ...unseeded].forEach((p, i) => {
    slots[i] = p.id;
  });
  const order = bracketOrder(size);
  const tables = Math.max(1, s.tables);
  const matches: BracketMatch[] = [];
  for (let i = 0; i < size; i += 2) {
    matches.push({ no: i / 2 + 1, a: slots[order[i] - 1], b: slots[order[i + 1] - 1], table: null, time: "" });
  }
  const played = matches.filter((m) => m.a !== null && m.b !== null);
  const times = waveTimes(Math.ceil(played.length / tables), s.startTime, s.endTime);
  played.forEach((m, i) => {
    m.table = (i % tables) + 1;
    m.time = times[Math.floor(i / tables)] ?? "";
  });
  return { kind: "knockout", at: Date.now(), size, rounds: Math.log2(size), matches };
}

type ScheduledMatch = { a: string | null; b: string | null; table: number | null; time: string };

/**
 * Gives each match of a draw its wave and position inside that wave, following the same
 * placement the draw functions use (pool rounds start on a new wave; the knockout first round
 * is packed in bracket order). Works on draws that were saved earlier, too.
 */
function drawSlots(draw: Draw, tables: number): { m: ScheduledMatch; wave: number; pos: number }[] {
  if (draw.kind === "knockout") {
    const played = draw.matches.filter((m): m is BracketMatch & { a: string; b: string } => m.a !== null && m.b !== null && m.table !== null);
    return played.map((m, i) => ({ m, wave: Math.floor(i / tables), pos: i % tables }));
  }
  const out: { m: ScheduledMatch; wave: number; pos: number }[] = [];
  const maxRound = Math.max(0, ...draw.pools.flatMap((p) => p.matches.map((m) => m.round)));
  let wave = 0;
  for (let r = 1; r <= maxRound; r++) {
    const round: PoolMatch[] = [];
    draw.pools.forEach((p) => p.matches.filter((m) => m.round === r).forEach((m) => round.push(m)));
    round.forEach((m, i) => out.push({ m, wave: wave + Math.floor(i / tables), pos: i % tables }));
    if (round.length > 0) wave += Math.ceil(round.length / tables);
  }
  return out;
}

/**
 * Schedules every division's draw of one event on the shared tables and time window.
 * Divisions play one after another, in division order, so no table and no player
 * (a player can enter several divisions) is booked twice at the same time.
 * Called after a draw is made or cleared; a single drawn division keeps its own schedule.
 */
export function scheduleEventDraws(ev: ManagedEvent): ManagedEvent {
  const drawn = ev.divisions.filter((d) => d.draw !== null);
  // With no draw there is nothing to place. A single remaining draw is spread over the full
  // event window again, because it may have been packed next to draws that were cleared.
  if (drawn.length === 0) return ev;
  const tables = Math.max(1, ev.settings.tables);
  const planned = drawn.map((d) => {
    const draw = structuredClone(d.draw) as Draw;
    return { id: d.id, draw, slots: drawSlots(draw, tables) };
  });
  const wavesOf = (slots: { wave: number }[]) => Math.max(0, ...slots.map((x) => x.wave + 1));
  const total = planned.reduce((n, p) => n + wavesOf(p.slots), 0);
  const times = waveTimes(total, ev.settings.startTime, ev.settings.endTime);
  let offset = 0;
  const byId = new Map<string, Draw>();
  for (const p of planned) {
    p.slots.forEach((x) => {
      x.m.table = x.pos + 1;
      x.m.time = times[offset + x.wave] ?? "";
    });
    byId.set(p.id, p.draw);
    offset += wavesOf(p.slots);
  }
  return { ...ev, divisions: ev.divisions.map((d) => (byId.has(d.id) ? { ...d, draw: byId.get(d.id) ?? d.draw } : d)) };
}

export function runDraw(ev: ManagedEvent, division: Division, players: Player[], rng: Rng = Math.random): Draw | null {
  const byId = new Map(players.map((p) => [p.id, p]));
  const list: DrawPlayer[] = division.entries.map((e) => ({ id: e.playerId, seed: e.seed, ptm: byId.get(e.playerId)?.ptm ?? "" }));
  if (list.length < 2) return null;
  const s = drawSettings(ev, division);
  return division.rules.format === "knockout" ? drawKnockout(list, s, rng) : drawPools(list, s, rng);
}
