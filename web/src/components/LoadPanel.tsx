import { initFormatFromFilename } from "../tm/format";

import { Button } from "./Button";
import { Panel } from "./Panel";

interface LoadPanelProps {
  wasmReady: boolean;
  bootError: string | null;
  error: string | null;
  canInitialize: boolean;
  exampleEnabled: boolean;
  onRulesFile: (text: string) => void;
  onInitFile: (text: string, format: "yaml" | "json") => void;
  onInitFileError: (message: string) => void;
  onLoadExample: () => void;
  onInitialize: () => void;
}

const FILE_LABEL_CLASSES = "flex flex-[1_1_14rem] flex-col gap-1.5 text-sm";

export function LoadPanel({
  wasmReady,
  bootError,
  error,
  canInitialize,
  exampleEnabled,
  onRulesFile,
  onInitFile,
  onInitFileError,
  onLoadExample,
  onInitialize,
}: LoadPanelProps) {
  const statusText = bootError
    ? "Failed to load WASM."
    : wasmReady
      ? "WASM ready — load files or use the example."
      : "Loading WASM…";

  return (
    <Panel headingId="load-heading" title="Machine files">
      <p className="mb-3 text-muted" role="status">
        {statusText}
      </p>
      {(bootError ?? error) && (
        <p className="mb-3 font-medium text-error" role="alert">
          {bootError ?? error}
        </p>
      )}

      <div className="mb-4 flex flex-wrap gap-4">
        <label className={FILE_LABEL_CLASSES}>
          Rules (CSV)
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={!wasmReady}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) {
                onRulesFile(await file.text());
              }
            }}
          />
        </label>
        <label className={FILE_LABEL_CLASSES}>
          Init (YAML or JSON)
          <input
            type="file"
            accept=".yaml,.yml,.json,application/json"
            disabled={!wasmReady}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) {
                return;
              }
              const format = initFormatFromFilename(file.name);
              if (!format) {
                onInitFileError("Init file must be .yaml, .yml, or .json");
                return;
              }
              onInitFile(await file.text(), format);
            }}
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={!exampleEnabled}
          onClick={onLoadExample}
        >
          Load <code className="font-mono text-[0.9em]">binary_add</code>{" "}
          example
        </Button>
        <Button disabled={!canInitialize} onClick={onInitialize}>
          Initialize
        </Button>
      </div>
    </Panel>
  );
}
