import { useState } from "react";

import {
  BUNDLED_EXAMPLES,
  DEFAULT_BUNDLED_EXAMPLE_ID,
} from "../tm/bundledExamples";

import { LOAD_EXAMPLE_INFO } from "../constants/loadHelp";

import { HoverInfoButton } from "./HoverInfoButton";

interface BundledExampleControlProps {
  disabled: boolean;
  showLabel?: boolean;
  onLoad: (exampleId: string) => void;
}

export function BundledExampleControl({
  disabled,
  showLabel = true,
  onLoad,
}: BundledExampleControlProps) {
  const [selectedExampleId, setSelectedExampleId] = useState(
    DEFAULT_BUNDLED_EXAMPLE_ID,
  );

  return (
    <label className="flex w-full min-w-0 flex-col gap-1.5 text-sm">
      {showLabel ? <span className="pl-2 font-medium">Examples</span> : null}
      <div className="flex rounded-md border border-line">
        <select
          className="min-w-0 flex-1 rounded-l-md border-0 bg-surface px-2.5 py-1.5 font-mono text-[0.9em] outline-none disabled:opacity-60"
          disabled={disabled}
          value={selectedExampleId}
          onChange={(e) => {
            setSelectedExampleId(e.target.value);
          }}
        >
          {BUNDLED_EXAMPLES.map((example) => (
            <option key={example.id} value={example.id}>
              {example.label}
            </option>
          ))}
        </select>
        <HoverInfoButton
          info={LOAD_EXAMPLE_INFO}
          variant="step"
          className="shrink-0 rounded-l-none rounded-r-md border-0 border-l border-line"
          disabled={disabled}
          onClick={() => {
            onLoad(selectedExampleId);
          }}
        >
          Load example
        </HoverInfoButton>
      </div>
    </label>
  );
}
