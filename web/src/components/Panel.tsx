import type { ReactNode } from "react";

interface PanelProps {
  headingId: string;
  title: string;
  children: ReactNode;
  headerCenter?: ReactNode;
  collapsible?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  whenCollapsed?: ReactNode;
}

function PanelHeading({
  headingId,
  title,
  headerCenter,
  collapsible,
  open,
  onOpenChange,
  bodyVisible,
}: {
  headingId: string;
  title: string;
  headerCenter?: ReactNode;
  collapsible: boolean;
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  bodyVisible: boolean;
}) {
  const marginClass = bodyVisible ? "mb-4" : "mb-0";
  if (collapsible) {
    return (
      <h2 id={headingId} className={`text-lg font-semibold ${marginClass}`}>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 text-left"
          aria-expanded={open}
          onClick={() => {
            onOpenChange?.(!open);
          }}
        >
          <span>{title}</span>
          <span className="shrink-0 text-xs font-normal text-muted">
            {open ? "Hide" : "Show"}
          </span>
        </button>
      </h2>
    );
  }

  if (!headerCenter) {
    return (
      <h2 id={headingId} className={`text-lg font-semibold ${marginClass}`}>
        {title}
      </h2>
    );
  }

  return (
    <div className={`relative ${marginClass}`}>
      <h2 id={headingId} className="text-lg font-semibold">
        {title}
      </h2>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {headerCenter}
      </div>
    </div>
  );
}

export function Panel({
  headingId,
  title,
  children,
  headerCenter,
  collapsible = false,
  open = true,
  onOpenChange,
  whenCollapsed,
}: PanelProps) {
  const bodyVisible = !collapsible || open;
  return (
    <section
      className="mb-4 rounded-lg border border-line bg-panel p-5"
      aria-labelledby={headingId}
    >
      <PanelHeading
        headingId={headingId}
        title={title}
        headerCenter={headerCenter}
        collapsible={collapsible}
        open={open}
        onOpenChange={onOpenChange}
        bodyVisible={bodyVisible}
      />
      {bodyVisible ? children : whenCollapsed}
    </section>
  );
}
