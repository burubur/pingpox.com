import fs from "node:fs";
import path from "node:path";
import { safeUrl } from "./tournament";

/** Course packages and the player evaluation service. Details come only from the owner. */
export const COURSES_FILE = path.join(process.cwd(), "data", "courses.json");

/** Default (Indonesian) name of the evaluation service. The page shows it translated. */
export const DEFAULT_EVALUATION_NAME = "Evaluasi Pemain";

export type CoursePackage = {
  id: string;
  name: string;
  description: string | null;
  price: string | null;
  location: string | null;
};

export type Evaluation = { name: string; comingSoon: boolean; description: string | null };

export type Courses = { bookingUrl: string | null; packages: CoursePackage[]; evaluation: Evaluation };

function str(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

let cache: Courses | null = null;

/** Reads data/courses.json. A malformed file fails the build. */
export function getCourses(): Courses {
  if (cache) return cache;
  const raw: unknown = JSON.parse(fs.readFileSync(COURSES_FILE, "utf8"));
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(`${COURSES_FILE}: harus berupa objek.`);
  }
  const row = raw as Record<string, unknown>;
  if (!Array.isArray(row.packages)) {
    throw new Error(`${COURSES_FILE}: "packages" harus berupa array.`);
  }
  const packages: CoursePackage[] = [];
  for (const item of row.packages) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const p = item as Record<string, unknown>;
    const id = str(p.id);
    const name = str(p.name);
    if (!id || !name) continue;
    packages.push({ id, name, description: str(p.description), price: str(p.price), location: str(p.location) });
  }
  const ev = (row.evaluation && typeof row.evaluation === "object" ? row.evaluation : {}) as Record<string, unknown>;
  const booking = str(row.booking_url);
  cache = {
    bookingUrl: booking ? safeUrl(booking) : null,
    packages,
    evaluation: {
      name: str(ev.name) ?? DEFAULT_EVALUATION_NAME,
      comingSoon: ev.coming_soon !== false,
      description: str(ev.description),
    },
  };
  return cache;
}
