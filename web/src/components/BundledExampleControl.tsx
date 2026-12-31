import { useState } from "react";

import {
  BUNDLED_EXAMPLES,
  DEFAULT_BUNDLED_EXAMPLE_ID,
} from "../tm/bundledExamples";

import { Button } from "./Button";

interface BundledExampleControlProps {
  disabled: boolean;
  onLoad: (exampleId: string) => void;
}

export function BundledExampleControl({
  disabled,
  onLoad,
}: BundledExampleControlProps) {
  const [selectedExampleId, setSelectedExampleId] = useState(
    DEFAULT_BUNDLED_EXAMPLE_ID,
  );

  return (
    <label className="flex w-full min-w-0 flex-col gap-1.5 text-sm">
      <span className="pl-2 font-medium">Bundled example</span>
      <div className="flex overflow-hidden rounded-md border border-line">
        <select
          className="min-w-0 flex-1 border-0 bg-surface px-2.5 py-1.5 font-mono text-[0.9em] outline-none disabled:opacity-55"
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
        <Button
          variant="secondary"
          className="shrink-0 rounded-none border-0 border-l border-line"
          disabled={disabled}
          onClick={() => {
            onLoad(selectedExampleId);
          }}
        >
          Load example
        </Button>
      </div>
    </label>
  );
}
