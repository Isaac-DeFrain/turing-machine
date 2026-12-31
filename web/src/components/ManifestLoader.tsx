import { initFormatFromFilename, isRulesCsvFilename } from "../tm/format";
import type { ManifestBundleUpload } from "../tm/tmLoad";
import { filePathFromFile, uploadBasename } from "../tm/tmLoad";

import { Button } from "./Button";

interface ManifestLoaderProps {
  wasmReady: boolean;
  canInitialize: boolean;
  loadTmBundle: (fileList: FileList) => Promise<ManifestBundleUpload>;
  onRulesFile: (text: string, path: string) => void;
  onInitFile: (text: string, format: "yaml" | "json", path: string) => void;
  onInitFileError: (message: string) => void;
  onTmBundleLoaded: (
    text: string,
    path: string,
    files: Record<string, string>,
  ) => void;
  loadFromFiles: () => void;
}

interface ManifestTmLoaderProps {
  wasmReady: boolean;
  loadTmBundle: (fileList: FileList) => Promise<ManifestBundleUpload>;
  onInitFileError: (message: string) => void;
  onTmBundleLoaded: (
    text: string,
    path: string,
    files: Record<string, string>,
  ) => void;
}

interface ManifestRulesLoaderProps {
  wasmReady: boolean;
  onInitFileError: (message: string) => void;
  onRulesFile: (text: string, path: string) => void;
}

interface ManifestInitLoaderProps {
  wasmReady: boolean;
  onInitFileError: (message: string) => void;
  onInitFile: (text: string, format: "yaml" | "json", path: string) => void;
}

interface ManifestInitRulesLoaderProps {
  wasmReady: boolean;
  onRulesFile: (text: string, path: string) => void;
  onInitFile: (text: string, format: "yaml" | "json", path: string) => void;
  onInitFileError: (message: string) => void;
}

const FILE_LABEL_CLASSES = "flex w-full flex-col gap-1.5 pl-2 text-sm";
const COLUMN = "flex min-w-0 flex-col gap-3 px-4 sm:px-8";

function ManifestTmLoader({
  wasmReady,
  loadTmBundle,
  onInitFileError,
  onTmBundleLoaded,
}: ManifestTmLoaderProps) {
  return (
    <section className={COLUMN} aria-labelledby="load-tm-heading">
      <h3 id="load-tm-heading" className="pl-2 text-sm font-medium">
        Machine folder
      </h3>
      <div className="flex flex-col gap-4">
        <label className={FILE_LABEL_CLASSES}>
          <input
            type="file"
            webkitdirectory=""
            multiple
            disabled={!wasmReady}
            onChange={async (e) => {
              const list = e.target.files;
              if (!list?.length) {
                return;
              }

              const bundle = await loadTmBundle(list);
              if (!bundle.ok) {
                onInitFileError(bundle.error);
                return;
              }

              onTmBundleLoaded(
                bundle.manifestText,
                bundle.manifestPath,
                bundle.companions,
              );
            }}
          />
        </label>
      </div>
    </section>
  );
}

function ManifestRulesLoader({
  wasmReady,
  onInitFileError,
  onRulesFile,
}: ManifestRulesLoaderProps) {
  return (
    <label className={FILE_LABEL_CLASSES}>
      Rules (.csv)
      <input
        type="file"
        accept=".csv,text/csv"
        disabled={!wasmReady}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) {
            return;
          }

          if (!isRulesCsvFilename(uploadBasename(file))) {
            onInitFileError("Rules file must be a .csv file.");
            return;
          }

          onRulesFile(await file.text(), filePathFromFile(file));
        }}
      />
    </label>
  );
}

function ManifestInitLoader({
  wasmReady,
  onInitFileError,
  onInitFile,
}: ManifestInitLoaderProps) {
  return (
    <label className={FILE_LABEL_CLASSES}>
      Init (.yaml / .json)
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

          onInitFile(await file.text(), format, filePathFromFile(file));
        }}
      />
    </label>
  );
}

function ManifestInitRulesLoader({
  wasmReady,
  onRulesFile,
  onInitFile,
  onInitFileError,
}: ManifestInitRulesLoaderProps) {
  return (
    <section
      className={`${COLUMN} border-t border-line pt-6 sm:border-t-0 sm:pt-0`}
      aria-labelledby="load-pair-heading"
    >
      <h3 id="load-pair-heading" className="pl-2 text-sm font-medium">
        Rules and init
      </h3>
      <div className="flex flex-col gap-4">
        <ManifestRulesLoader
          wasmReady={wasmReady}
          onInitFileError={onInitFileError}
          onRulesFile={onRulesFile}
        />
        <ManifestInitLoader
          wasmReady={wasmReady}
          onInitFileError={onInitFileError}
          onInitFile={onInitFile}
        />
      </div>
    </section>
  );
}

export function ManifestLoader({
  wasmReady,
  canInitialize,
  loadTmBundle,
  onRulesFile,
  onInitFile,
  onInitFileError,
  onTmBundleLoaded,
  loadFromFiles,
}: ManifestLoaderProps) {
  return (
    <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-line">
          <ManifestTmLoader
            wasmReady={wasmReady}
            loadTmBundle={loadTmBundle}
            onInitFileError={onInitFileError}
            onTmBundleLoaded={onTmBundleLoaded}
          />
          <ManifestInitRulesLoader
            wasmReady={wasmReady}
            onRulesFile={onRulesFile}
            onInitFile={onInitFile}
            onInitFileError={onInitFileError}
          />
        </div>
      </div>
      <div className="flex shrink-0 justify-center sm:justify-end sm:px-4">
        <Button disabled={!canInitialize} onClick={loadFromFiles}>
          Initialize
        </Button>
      </div>
    </div>
  );
}
