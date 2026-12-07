import type { Lang } from "./i18n";

export type PlayerGender = "putra" | "putri";

export type PlayerMatch = {
  tournament: string;
  when: string | null;
  outcome: string | null;
};

export type Player = {
  id: string;
  name: string;
  gender: PlayerGender | null;
  province: string | null;
  category: string | null;
  rank: number | null;
  matches: number | null;
  wins: number | null;
  results: PlayerMatch[];
  history: PlayerMatch[];
};

export function genderLabel(gender: PlayerGender | null, lang: Lang = "id"): string | null {
  if (gender === "putra") return lang === "en" ? "Men" : "Putra";
  if (gender === "putri") return lang === "en" ? "Women" : "Putri";
  return null;
}
