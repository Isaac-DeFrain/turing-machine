import { ManifestLoader } from "./ManifestLoader";
import { ExampleLoader } from "./ExampleLoader";
import { Panel } from "./Panel";

interface LoadPanelProps {
  wasmReady: boolean;
  bootError: string | null;
  error: string | null;
  canInitialize: boolean;
  exampleEnabled: boolean;
  onRulesFile: (text: string, path: string) => void;
  onInitFile: (text: string, format: "yaml" | "json", path: string) => void;
  onInitFileError: (message: string) => void;
  onTmManifestFile: (text: string, path: string) => void;
  onTmCompanionFiles: (files: Record<string, string>) => void;
  onLoadExample: (exampleId: string) => void;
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
  onTmManifestFile,
  onTmCompanionFiles,
  onLoadExample,
  onInitialize,
}: LoadPanelProps) {
  const statusText = bootError
    ? "Failed to load WASM."
    : wasmReady
      ? "Load files or choose a bundled example."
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

      <ManifestLoader
        wasmReady={wasmReady}
        canInitialize={canInitialize}
        onRulesFile={onRulesFile}
        onInitFile={onInitFile}
        onInitFileError={onInitFileError}
        onTmManifestFile={onTmManifestFile}
        onTmCompanionFiles={onTmCompanionFiles}
        onInitialize={onInitialize}
      />

      <ExampleLoader
        exampleEnabled={exampleEnabled}
        onLoadExample={onLoadExample}
      />
    </Panel>
  );
}
