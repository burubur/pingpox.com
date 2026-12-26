import drawsJson from "@/data/draws.json";
import { compareByStart, type Tournament } from "./tournament";

/** Published public draws. Bundled through a static import so SSR never reads the disk. */
export const DRAWS_FILE = "data/draws.json";

export type DrawPlayer = {
  name: string;
  seed: number | null;
  club: string | null;
  /** True when the organizer has published this player as advancing from the pool. */
  advanced: boolean;
};

export type PoolMatch = {
  round: number;
  a: string;
  b: string;
  score: string | null;
  table: number | null;
  time: string | null;
};

export type DrawPool = {
  name: string;
  players: DrawPlayer[];
  matches: PoolMatch[];
};

export type QualificationDraw = {
  advance: number;
  pools: DrawPool[];
};

export type BracketMatch = {
  a: string | null;
  b: string | null;
  winner: "a" | "b" | null;
  score: string | null;
  /** True when one side is empty because the other player received a bye. */
  bye: boolean;
};

export type MainRound = {
  /** Optional published round title. When omitted, the page labels the round from its place in the bracket. */
  name: string | null;
  matches: BracketMatch[];
};

export type MainDraw = {
  rounds: MainRound[];
};

export type PublishedDraw = {
  tournamentId: string;
  tournamentName: string | null;
  division: string;
  sample: boolean;
  publishedAt: string | null;
  qualification: QualificationDraw | null;
  main: MainDraw | null;
};

export type DrawCatalog = {
  source: string | null;
  updatedAt: string | null;
  draws: PublishedDraw[];
};

export type DrawTournamentOption = {
  id: string;
  name: string;
  categories: string[];
  sample: boolean;
  /** True when this id has a page in data/tournaments.json. */
  listed: boolean;
};

function str(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function fail(path: string, message: string): never {
  throw new Error(`${DRAWS_FILE}: ${path} ${message}`);
}

function parsePlayer(value: unknown, path: string): DrawPlayer {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(path, "harus berupa objek.");
  const row = value as Record<string, unknown>;
  const name = str(row.name);
  if (!name) fail(path, 'butuh "name".');
  const seed = num(row.seed);
  return {
    name,
    seed: seed !== null && seed >= 1 ? Math.floor(seed) : null,
    club: str(row.club),
    advanced: row.advanced === true,
  };
}

function parsePoolMatch(value: unknown, path: string): PoolMatch {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(path, "harus berupa objek.");
  const row = value as Record<string, unknown>;
  const a = str(row.a);
  const b = str(row.b);
  const round = num(row.round);
  if (!a || !b || round === null || round < 1) fail(path, 'butuh "round", "a", dan "b".');
  const table = num(row.table);
  return {
    round: Math.floor(round),
    a,
    b,
    score: str(row.score),
    table: table !== null && table >= 1 ? Math.floor(table) : null,
    time: str(row.time),
  };
}

function parsePool(value: unknown, path: string): DrawPool {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(path, "harus berupa objek.");
  const row = value as Record<string, unknown>;
  const name = str(row.name);
  if (!name) fail(path, 'butuh "name".');
  if (!Array.isArray(row.players) || row.players.length === 0) fail(path, '"players" harus berupa array berisi.');
  if (!Array.isArray(row.matches)) fail(path, '"matches" harus berupa array.');
  return {
    name,
    players: row.players.map((player, i) => parsePlayer(player, `${path}.players[${i}]`)),
    matches: row.matches.map((match, i) => parsePoolMatch(match, `${path}.matches[${i}]`)),
  };
}

function parseQualification(value: unknown, path: string): QualificationDraw | null {
  if (value === null || value === undefined) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(path, "harus berupa objek atau null.");
  const row = value as Record<string, unknown>;
  if (!Array.isArray(row.pools) || row.pools.length === 0) fail(path, '"pools" harus berupa array berisi.');
  const advance = num(row.advance);
  return {
    advance: advance !== null && advance >= 1 ? Math.floor(advance) : 1,
    pools: row.pools.map((pool, i) => parsePool(pool, `${path}.pools[${i}]`)),
  };
}

function parseBracketMatch(value: unknown, path: string, roundIndex: number): BracketMatch {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(path, "harus berupa objek.");
  const row = value as Record<string, unknown>;
  const a = str(row.a);
  const b = str(row.b);
  const oneSide = (a === null) !== (b === null);
  // Opening-round byes are stored as a single named player. Later-round nulls mean "waiting for winner".
  const bye = row.bye === true || (roundIndex === 0 && oneSide);
  let winner: "a" | "b" | null = row.winner === "a" || row.winner === "b" ? row.winner : null;
  if (bye && winner === null) winner = a ? "a" : b ? "b" : null;
  return { a, b, winner, score: str(row.score), bye };
}

function parseMain(value: unknown, path: string): MainDraw | null {
  if (value === null || value === undefined) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(path, "harus berupa objek atau null.");
  const row = value as Record<string, unknown>;
  if (!Array.isArray(row.rounds) || row.rounds.length === 0) fail(path, '"rounds" harus berupa array berisi.');
  const rounds = row.rounds.map((round, i) => {
    if (!round || typeof round !== "object" || Array.isArray(round)) fail(`${path}.rounds[${i}]`, "harus berupa objek.");
    const matches = (round as { matches?: unknown }).matches;
    if (!Array.isArray(matches) || matches.length === 0) fail(`${path}.rounds[${i}]`, '"matches" harus berupa array berisi.');
    return {
      name: str((round as { name?: unknown }).name),
      matches: matches.map((match, j) => parseBracketMatch(match, `${path}.rounds[${i}].matches[${j}]`, i)),
    };
  });
  return { rounds };
}

function parseDraw(value: unknown, index: number): PublishedDraw {
  const path = `draws[${index}]`;
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(path, "harus berupa objek.");
  const row = value as Record<string, unknown>;
  const tournamentId = str(row.tournament_id);
  const division = str(row.division);
  if (!tournamentId || !division) fail(path, 'butuh "tournament_id" dan "division".');
  const qualification = parseQualification(row.qualification, `${path}.qualification`);
  const main = parseMain(row.main, `${path}.main`);
  if (!qualification && !main) fail(path, "butuh qualification, main, atau keduanya.");
  return {
    tournamentId,
    tournamentName: str(row.tournament_name),
    division,
    sample: row.sample === true,
    publishedAt: str(row.published_at),
    qualification,
    main,
  };
}

let cache: DrawCatalog | null = null;

/** Reads and validates data/draws.json. A malformed file fails the build. */
export function getDrawCatalog(): DrawCatalog {
  if (cache) return cache;
  const raw: unknown = drawsJson;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(`${DRAWS_FILE}: harus berupa objek.`);
  }
  const row = raw as Record<string, unknown>;
  if (!Array.isArray(row.draws)) {
    throw new Error(`${DRAWS_FILE}: "draws" harus berupa array.`);
  }
  const seen = new Set<string>();
  const draws = row.draws.map(parseDraw).filter((draw) => {
    const key = `${draw.tournamentId}\0${draw.division}`;
    if (seen.has(key)) {
      throw new Error(`${DRAWS_FILE}: undian "${draw.tournamentId}" / "${draw.division}" duplikat.`);
    }
    seen.add(key);
    return true;
  });
  cache = { source: str(row.source), updatedAt: str(row.updated_at), draws };
  return cache;
}

export function findDraw(tournamentId: string, division: string): PublishedDraw | undefined {
  return getDrawCatalog().draws.find((draw) => draw.tournamentId === tournamentId && draw.division === division);
}

export function drawsForTournament(tournamentId: string): PublishedDraw[] {
  return getDrawCatalog().draws.filter((draw) => draw.tournamentId === tournamentId);
}

/** Tournament choices for /undian: every listed event, plus sample draw events that are not in tournaments.json. */
export function drawTournamentOptions(tournaments: Tournament[]): DrawTournamentOption[] {
  const listed = tournaments
    .slice()
    .sort(compareByStart)
    .map((t) => ({ id: t.id, name: t.name, categories: t.categories, sample: t.sample, listed: true }));
  const known = new Set(listed.map((t) => t.id));
  const extras: DrawTournamentOption[] = [];
  for (const draw of getDrawCatalog().draws) {
    if (known.has(draw.tournamentId)) continue;
    known.add(draw.tournamentId);
    const divisions = drawsForTournament(draw.tournamentId).map((d) => d.division);
    extras.push({
      id: draw.tournamentId,
      name: draw.tournamentName ?? draw.tournamentId,
      categories: divisions,
      sample: draw.sample || draw.tournamentId.startsWith("contoh-"),
      listed: false,
    });
  }
  return [...listed, ...extras];
}

export function divisionsFor(option: DrawTournamentOption, draws: PublishedDraw[]): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const name of [...option.categories, ...draws.filter((d) => d.tournamentId === option.id).map((d) => d.division)]) {
    if (seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

export function drawHref(tournamentId?: string, division?: string, section?: "kualifikasi" | "utama"): string {
  const params = new URLSearchParams();
  if (tournamentId) params.set("turnamen", tournamentId);
  if (division) params.set("divisi", division);
  if (section) params.set("bagian", section);
  const query = params.toString();
  return query ? `/undian?${query}` : "/undian";
}
