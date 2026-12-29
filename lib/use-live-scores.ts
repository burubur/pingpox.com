"use client";

import { useEffect, useState } from "react";
import { readAllShared, subscribeAllShared, type SharedScore } from "@/lib/score-sync";

/**
 * Live scores for a set of tables, kept in sync with the referee scoreboard in this browser.
 * `enabled` is the feature flag: when it is off the hook stays empty and never touches storage.
 */
export function useLiveCourtScores(courtIds: readonly number[], enabled: boolean): Record<number, SharedScore> {
  const key = courtIds.join(",");
  const [scores, setScores] = useState<Record<number, SharedScore>>({});

  useEffect(() => {
    if (!enabled) {
      setScores({});
      return;
    }
    const ids = key === "" ? [] : key.split(",").map(Number);
    setScores(readAllShared(ids));
    return subscribeAllShared(
      ids,
      (court, value) => {
        setScores((prev) => {
          const cur = prev[court];
          if (cur && value.rev < cur.rev) return prev;
          if (cur && cur.rev === value.rev) return prev;
          return { ...prev, [court]: value };
        });
      },
      (court) => {
        setScores((prev) => {
          if (!(court in prev)) return prev;
          const next = { ...prev };
          delete next[court];
          return next;
        });
      },
    );
  }, [enabled, key]);

  return scores;
}
