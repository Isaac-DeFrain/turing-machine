import { initFormatFromFilename } from "../tm/format";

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
    <section className="panel load-panel" aria-labelledby="load-heading">
      <h2 id="load-heading">Machine files</h2>
      <p className="status" role="status">
        {statusText}
      </p>
      {(bootError ?? error) && (
        <p className="error" role="alert">
          {bootError ?? error}
        </p>
      )}

      <div className="load-row">
        <label className="file-label">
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
        <label className="file-label">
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

      <div className="load-actions">
        <button
          type="button"
          className="secondary"
          disabled={!exampleEnabled}
          onClick={onLoadExample}
        >
          Load <code>binary_add</code> example
        </button>
        <button
          type="button"
          disabled={!canInitialize}
          onClick={onInitialize}
        >
          Initialize
        </button>
      </div>
    </section>
  );
}