import type { ReactNode } from "react";

interface PanelProps {
  headingId: string;
  title: string;
  children: ReactNode;
}

export function Panel({ headingId, title, children }: PanelProps) {
  return (
    <section
      className="mb-4 rounded-lg border border-line bg-panel p-5"
      aria-labelledby={headingId}
    >
      <h2 id={headingId} className="mb-4 text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}
