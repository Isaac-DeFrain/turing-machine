import { initFormatFromFilename, isRulesCsvFilename } from "../tm/format";
import type { ManifestBundleUpload } from "../tm/tmLoad";
import { filePathFromFile, uploadBasename } from "../tm/tmLoad";

import {
  INITIALIZE_PAIR_INFO,
  INITIALIZE_TM_INFO,
} from "../constants/loadHelp";

import { HoverInfoButton } from "./HoverInfoButton";

interface ManifestLoaderProps {
  wasmReady: boolean;
  canInitializeTm: boolean;
  canInitializePair: boolean;
  loadTmBundle: (fileList: FileList) => Promise<ManifestBundleUpload>;
  onRulesFile: (text: string, path: string) => void;
  onInitFile: (text: string, format: "yaml" | "json", path: string) => void;
  onInitFileError: (message: string) => void;
  onTmBundleLoaded: (
    text: string,
    path: string,
    files: Record<string, string>,
  ) => void;
  onInitializeTm: () => void;
  onInitializePair: () => void;
  pairFileInputsKey: number;
}

interface ManifestTmLoaderProps {
  wasmReady: boolean;
  canInitialize: boolean;
  loadTmBundle: (fileList: FileList) => Promise<ManifestBundleUpload>;
  onInitFileError: (message: string) => void;
  onTmBundleLoaded: (
    text: string,
    path: string,
    files: Record<string, string>,
  ) => void;
  onInitialize: () => void;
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
  canInitialize: boolean;
  pairFileInputsKey: number;
  onRulesFile: (text: string, path: string) => void;
  onInitFile: (text: string, format: "yaml" | "json", path: string) => void;
  onInitFileError: (message: string) => void;
  onInitialize: () => void;
}

const FILE_LABEL_CLASSES = "flex w-full flex-col gap-1.5 pl-2 text-sm";
const SECTION = "flex h-full min-w-0 flex-col gap-3 py-6";
const SECTION_BODY = "flex flex-1 flex-col gap-4";
const INITIALIZE_ROW = "mt-auto flex justify-start pl-2";
const COLUMN_DIVIDER =
  "hidden w-px shrink-0 self-center bg-line sm:block sm:h-[calc(100%-3rem)]";

function ManifestTmLoader({
  wasmReady,
  canInitialize,
  loadTmBundle,
  onInitFileError,
  onTmBundleLoaded,
  onInitialize,
}: ManifestTmLoaderProps) {
  return (
    <section
      className={`${SECTION} sm:pl-12`}
      aria-labelledby="load-tm-heading"
    >
      <h3 id="load-tm-heading" className="pl-2 text-sm font-medium">
        Machine
      </h3>
      <div className={SECTION_BODY}>
        <label className={FILE_LABEL_CLASSES}>
          <input
            type="file"
            accept=".tm"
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
        <div className={INITIALIZE_ROW}>
          <HoverInfoButton
            info={INITIALIZE_TM_INFO}
            disabled={!canInitialize}
            onClick={onInitialize}
          >
            Initialize
          </HoverInfoButton>
        </div>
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
  canInitialize,
  pairFileInputsKey,
  onRulesFile,
  onInitFile,
  onInitFileError,
  onInitialize,
}: ManifestInitRulesLoaderProps) {
  return (
    <section
      className={`${SECTION} sm:pl-12`}
      aria-labelledby="load-pair-heading"
    >
      <h3 id="load-pair-heading" className="pl-2 text-sm font-medium">
        Rules and init
      </h3>
      <div key={pairFileInputsKey} className={SECTION_BODY}>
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
        <div className={INITIALIZE_ROW}>
          <HoverInfoButton
            info={INITIALIZE_PAIR_INFO}
            disabled={!canInitialize}
            onClick={onInitialize}
          >
            Initialize
          </HoverInfoButton>
        </div>
      </div>
    </section>
  );
}

export function ManifestLoader({
  wasmReady,
  canInitializeTm,
  canInitializePair,
  loadTmBundle,
  onRulesFile,
  onInitFile,
  onInitFileError,
  onTmBundleLoaded,
  onInitializeTm,
  onInitializePair,
  pairFileInputsKey,
}: ManifestLoaderProps) {
  return (
    <div className="min-w-0">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-stretch sm:gap-0">
        <ManifestTmLoader
          wasmReady={wasmReady}
          canInitialize={canInitializeTm}
          loadTmBundle={loadTmBundle}
          onInitFileError={onInitFileError}
          onTmBundleLoaded={onTmBundleLoaded}
          onInitialize={onInitializeTm}
        />
        <div aria-hidden className={COLUMN_DIVIDER} />
        <ManifestInitRulesLoader
          wasmReady={wasmReady}
          canInitialize={canInitializePair}
          pairFileInputsKey={pairFileInputsKey}
          onRulesFile={onRulesFile}
          onInitFile={onInitFile}
          onInitFileError={onInitFileError}
          onInitialize={onInitializePair}
        />
      </div>
    </div>
  );
}
