import type { Metadata } from "next";
import { VenueDirectory } from "@/components/VenueDirectory";
import { getVenues } from "@/lib/venues";

const TITLE = "Lokasi";
const DESCRIPTION =
  "Direktori lokasi latihan dan venue turnamen tenis meja di Indonesia. Info publik saja, tanpa nomor telepon atau kontak pribadi.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/lokasi" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/lokasi" },
};

export default function LocationsPage() {
  return <VenueDirectory venues={getVenues()} />;
}
