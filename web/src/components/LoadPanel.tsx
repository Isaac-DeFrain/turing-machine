import type { ManifestBundleUpload } from "../tm/tmLoad";

import { ExampleLoader } from "./ExampleLoader";
import { ManifestLoader } from "./ManifestLoader";
import { Panel } from "./Panel";

interface LoadPanelProps {
  wasmReady: boolean;
  bootError: string | null;
  error: string | null;
  canInitialize: boolean;
  exampleEnabled: boolean;
  loadTmBundle: (fileList: FileList) => Promise<ManifestBundleUpload>;
  onRulesFile: (text: string, path: string) => void;
  onInitFile: (text: string, format: "yaml" | "json", path: string) => void;
  onInitFileError: (message: string) => void;
  onTmBundleLoaded: (
    text: string,
    path: string,
    files: Record<string, string>,
  ) => void;
  onLoadExample: (exampleId: string) => void;
  loadFromFiles: () => void;
}

export function LoadPanel({
  wasmReady,
  bootError,
  error,
  canInitialize,
  exampleEnabled,
  loadTmBundle,
  onRulesFile,
  onInitFile,
  onInitFileError,
  onTmBundleLoaded,
  onLoadExample,
  loadFromFiles,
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
        loadTmBundle={loadTmBundle}
        onRulesFile={onRulesFile}
        onInitFile={onInitFile}
        onInitFileError={onInitFileError}
        onTmBundleLoaded={onTmBundleLoaded}
        loadFromFiles={loadFromFiles}
      />

      <ExampleLoader
        exampleEnabled={exampleEnabled}
        onLoadExample={onLoadExample}
      />
    </Panel>
  );
}
