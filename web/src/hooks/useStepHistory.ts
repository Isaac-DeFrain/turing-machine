import { useCallback, useEffect, useMemo, useState } from "react";

import type { HistoryEntry } from "../tm/types";

const STORAGE_KEY = "tm.history";

function loadEntries(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    return JSON.parse(raw) as HistoryEntry[];
  } catch {
    return [];
  }
}

function persistEntries(entries: HistoryEntry[]) {
  if (entries.length === 0) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

export function useStepHistory() {
  const [entries, setEntries] = useState<HistoryEntry[]>(loadEntries);

  useEffect(() => {
    persistEntries(entries);
  }, [entries]);

  const current = useMemo(
    () => (entries.length > 0 ? entries[entries.length - 1] : null),
    [entries],
  );

  const push = useCallback((entry: HistoryEntry) => {
    setEntries((prev) => [...prev, entry]);
  }, []);

  const pop = useCallback(() => {
    setEntries((prev) => (prev.length === 0 ? prev : prev.slice(0, -1)));
  }, []);

  const clear = useCallback(() => {
    setEntries([]);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  const rewindTo = useCallback((count: number) => {
    setEntries((prev) => prev.slice(0, count));
  }, []);

  return { entries, current, push, pop, clear, rewindTo };
}
