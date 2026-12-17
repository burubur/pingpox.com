import type { Metadata } from "next";
import ComingSoon from "@/components/ComingSoon";

export const metadata: Metadata = { robots: { index: false } };

export default function Page() {
  return <ComingSoon title="soon.participants.title" text="soon.participants.text" />;
}
