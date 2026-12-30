import { useState } from "react";

import {
  BUNDLED_EXAMPLES,
  DEFAULT_BUNDLED_EXAMPLE_ID,
} from "../tm/bundledExamples";

import { Button } from "./Button";

interface LoadPanelInitializeProps {
  canInitialize: boolean;
  exampleEnabled: boolean;
  onLoadExample: (exampleId: string) => void;
  onInitialize: () => void;
}

export function LoadPanelInitialize({
  canInitialize,
  exampleEnabled,
  onLoadExample,
  onInitialize,
}: LoadPanelInitializeProps) {
  const [selectedExampleId, setSelectedExampleId] = useState(
    DEFAULT_BUNDLED_EXAMPLE_ID,
  );

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm sm:max-w-xs">
        <span className="pl-2 font-medium">Bundled example</span>
        <select
          className="rounded-md border border-line bg-surface px-2.5 py-1.5 font-mono text-[0.9em] disabled:opacity-55"
          disabled={!exampleEnabled}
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
      </label>
      <div className="flex flex-wrap gap-2 pl-2 sm:pl-0">
        <Button
          variant="secondary"
          disabled={!exampleEnabled}
          onClick={() => {
            onLoadExample(selectedExampleId);
          }}
        >
          Load example
        </Button>
        <Button disabled={!canInitialize} onClick={onInitialize}>
          Initialize
        </Button>
      </div>
    </div>
  );
}