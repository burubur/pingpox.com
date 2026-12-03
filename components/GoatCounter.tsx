"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackPageview } from "@/lib/goatcounter";

/**
 * Send one GoatCounter pageview for the landing route and each App Router
 * navigation. Search params are omitted, matching the DKM site's counter.
 */
export function GoatCounterPageviews() {
  const pathname = usePathname();

  useEffect(() => {
    trackPageview(pathname);
  }, [pathname]);

  return null;
}
