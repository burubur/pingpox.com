import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CourtScoreboard from "@/components/CourtScoreboard";
import ScoreboardOff from "@/components/ScoreboardOff";
import { getCourtBoard } from "@/lib/courts";
import { isRefereeScoreboardEnabled } from "@/lib/flags";

type Params = { params: { court: string } };

/** Every table of the example board gets a page. Any other id is a 404. */
export const dynamicParams = false;

export function generateStaticParams() {
  return getCourtBoard().tables.map((t) => ({ court: String(t.id) }));
}

function findTable(raw: string) {
  const n = Number(raw);
  return Number.isInteger(n) ? getCourtBoard().tables.find((t) => t.id === n && String(t.id) === raw) : undefined;
}

export function generateMetadata({ params }: Params): Metadata {
  const table = findTable(params.court);
  if (!table) return {};
  const title = `Papan skor Meja ${table.id}`;
  const description = "Papan skor wasit untuk satu meja. Tampilan contoh dengan data contoh; skor hanya disimpan di halaman ini.";
  const url = `/meja/${table.id}/skor`;
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url } };
}

export default function CourtScorePage({ params }: Params) {
  const table = findTable(params.court);
  if (!table) notFound();
  if (!isRefereeScoreboardEnabled()) return <ScoreboardOff court={table.id} />;
  const { bestOf, event, venue } = getCourtBoard();
  return <CourtScoreboard table={table} bestOf={bestOf} event={event} venue={venue} />;
}
