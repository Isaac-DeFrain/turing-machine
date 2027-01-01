import type { ManifestBundleUpload } from "../tm/tmLoad";

import { ExampleLoader } from "./ExampleLoader";
import { ManifestLoader } from "./ManifestLoader";
import { Panel } from "./Panel";
import { PanelAlert } from "./PanelAlert";

interface LoadPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  simulating: boolean;
  wasmReady: boolean;
  bootError: string | null;
  error: string | null;
  canInitializeTm: boolean;
  canInitializePair: boolean;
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
  onInitializeTm: () => void;
  onInitializePair: () => void;
  pairFileInputsKey: number;
}

export function LoadPanel({
  open,
  onOpenChange,
  simulating,
  wasmReady,
  bootError,
  error,
  canInitializeTm,
  canInitializePair,
  exampleEnabled,
  loadTmBundle,
  onRulesFile,
  onInitFile,
  onInitFileError,
  onTmBundleLoaded,
  onLoadExample,
  onInitializeTm,
  onInitializePair,
  pairFileInputsKey,
}: LoadPanelProps) {
  const statusText = bootError
    ? "Failed to load WASM."
    : wasmReady
      ? "Load files or choose a bundled example."
      : "Loading WASM…";

  const alertMessage = bootError ?? error;

  const exampleLoader = (
    <ExampleLoader
      compact={simulating && !open}
      showLabel={open}
      exampleEnabled={exampleEnabled}
      onLoadExample={onLoadExample}
    />
  );

  return (
    <Panel
      headingId="load-heading"
      title="Machine files"
      collapsible
      open={open}
      onOpenChange={onOpenChange}
      whenCollapsed={
        simulating ? (
          <div className="flex flex-col gap-3">
            {alertMessage ? <PanelAlert message={alertMessage} /> : null}
            <div className="px-4 sm:px-8">{exampleLoader}</div>
          </div>
        ) : alertMessage ? (
          <PanelAlert message={alertMessage} />
        ) : null
      }
    >
      <p className="mb-3 text-muted" role="status">
        {statusText}
      </p>
      {alertMessage ? <PanelAlert message={alertMessage} /> : null}

      <div className="mt-3 flex flex-col px-4 sm:px-8">
        <ManifestLoader
          wasmReady={wasmReady}
          canInitializeTm={canInitializeTm}
          canInitializePair={canInitializePair}
          loadTmBundle={loadTmBundle}
          onRulesFile={onRulesFile}
          onInitFile={onInitFile}
          onInitFileError={onInitFileError}
          onTmBundleLoaded={onTmBundleLoaded}
          onInitializeTm={onInitializeTm}
          onInitializePair={onInitializePair}
          pairFileInputsKey={pairFileInputsKey}
        />

        {exampleLoader}
      </div>
    </Panel>
  );
}
