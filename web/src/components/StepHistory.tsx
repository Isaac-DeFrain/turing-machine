import type { HistoryEntry } from "../tm/types";

interface StepHistoryProps {
  entries: HistoryEntry[];
  onRewindTo: (entryCount: number) => void;
}

export function StepHistory({ entries, onRewindTo }: StepHistoryProps) {
  if (entries.length === 0) {
    return null;
  }

  return (
    <div className="mt-5">
      <p className="mb-2 text-sm text-muted">Step history</p>
      <ol className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-line p-2 text-sm">
        {entries.map((entry, i) => (
          <li key={i}>
            <button
              type="button"
              className="w-full cursor-pointer rounded px-2 py-1 text-left font-mono text-xs hover:bg-accent/10"
              onClick={() => onRewindTo(i)}
            >
              {i + 1}
              {". "}
              <span className="text-muted">
                {entry.fromState} → {entry.toState}
              </span>{" "}
              read {entry.step.head} / write {entry.step.write}{" "}
              {entry.step.direction}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
