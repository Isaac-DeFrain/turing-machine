import { ManifestInitializer } from "./ManifestInitializer";
import { LoadPanelInitialize } from "./LoadPanelInitialize";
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
  onTmManifestFile: (text: string) => void;
  onTmCompanionFiles: (files: Record<string, string>) => void;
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
  onTmManifestFile,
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

      <ManifestInitializer
        wasmReady={wasmReady}
        onRulesFile={onRulesFile}
        onInitFile={onInitFile}
        onInitFileError={onInitFileError}
        onTmManifestFile={onTmManifestFile}
      />

      <LoadPanelInitialize
        canInitialize={canInitialize}
        exampleEnabled={exampleEnabled}
        onLoadExample={onLoadExample}
        onInitialize={onInitialize}
      />
    </Panel>
  );
}
