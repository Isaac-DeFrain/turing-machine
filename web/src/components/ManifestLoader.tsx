import { initFormatFromFilename } from "../tm/format";
import { filePathFromFile, mergeUploadedFiles } from "../tm/tmLoad";

import { Button } from "./Button";

interface ManifestLoaderProps {
  wasmReady: boolean;
  canInitialize: boolean;
  onRulesFile: (text: string, path: string) => void;
  onInitFile: (text: string, format: "yaml" | "json", path: string) => void;
  onInitFileError: (message: string) => void;
  onTmManifestFile: (text: string, path: string) => void;
  onTmCompanionFiles: (files: Record<string, string>) => void;
  onInitialize: () => void;
}

const FILE_LABEL_CLASSES = "flex w-full flex-col gap-1.5 pl-2 text-sm";
const COLUMN = "flex min-w-0 flex-col gap-3 px-4 sm:px-8";

export function ManifestLoader({
  wasmReady,
  canInitialize,
  onRulesFile,
  onInitFile,
  onInitFileError,
  onTmManifestFile,
  onTmCompanionFiles,
  onInitialize,
}: ManifestLoaderProps) {
  return (
    <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-line">
          <section className={COLUMN} aria-labelledby="load-tm-heading">
            <h3 id="load-tm-heading" className="pl-2 text-sm font-medium">
              Manifest (.tm)
            </h3>
            <div className="flex flex-col gap-4">
              <label className={FILE_LABEL_CLASSES}>
                <input
                  type="file"
                  accept=".tm,.csv,.yaml,.yml,.json"
                  multiple
                  disabled={!wasmReady}
                  onChange={async (e) => {
                    const list = e.target.files;
                    if (!list?.length) {
                      return;
                    }

                    const merged = await mergeUploadedFiles({}, list);
                    let manifestText = "";
                    let manifestPath = "";
                    for (const file of Array.from(list)) {
                      if (!file.name.toLowerCase().endsWith(".tm")) {
                        continue;
                      }

                      manifestPath = filePathFromFile(file);
                      manifestText = merged[manifestPath] ?? (await file.text());
                    }

                    if (!manifestText) {
                      return;
                    }

                    onTmManifestFile(manifestText, manifestPath);
                    onTmCompanionFiles(merged);
                  }}
                />
              </label>
            </div>
          </section>

          <section
            className={`${COLUMN} border-t border-line pt-6 sm:border-t-0 sm:pt-0`}
            aria-labelledby="load-pair-heading"
          >
            <div className="flex flex-col gap-4">
              <label className={FILE_LABEL_CLASSES}>
                Rules (.csv)
                <input
                  type="file"
                  accept=".csv,text/csv"
                  disabled={!wasmReady}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      onRulesFile(await file.text(), filePathFromFile(file));
                    }
                  }}
                />
              </label>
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
                      onInitFileError(
                        "Init file must be .yaml, .yml, or .json",
                      );
                      return;
                    }

                    onInitFile(await file.text(), format, filePathFromFile(file));
                  }}
                />
              </label>
            </div>
          </section>
        </div>
      </div>
      <div className="flex shrink-0 justify-center sm:justify-end sm:px-4">
        <Button disabled={!canInitialize} onClick={onInitialize}>
          Initialize
        </Button>
      </div>
    </div>
  );
}
