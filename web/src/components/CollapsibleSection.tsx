import { type ReactNode, useId, useState } from "react";

interface CollapsibleSectionProps {
  title: string;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}

export function CollapsibleSection({
  title,
  defaultOpen = true,
  className = "",
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const headingId = useId();
  const panelId = useId();

  return (
    <section
      className={`mt-5 border-t border-line pt-5 ${className}`.trim()}
      aria-labelledby={headingId}
    >
      <h3 id={headingId} className="mb-2">
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 text-left text-sm font-medium text-ink"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((visible) => !visible)}
        >
          <span>{title}</span>
          <span className="shrink-0 text-xs font-normal text-muted">
            {open ? "Hide" : "Show"}
          </span>
        </button>
      </h3>
      {open ? <div id={panelId}>{children}</div> : null}
    </section>
  );
}
