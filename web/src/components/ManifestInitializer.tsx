import { initFormatFromFilename } from "../tm/format";

interface ManifestInitializerProps {
  wasmReady: boolean;
  onRulesFile: (text: string) => void;
  onInitFile: (text: string, format: "yaml" | "json") => void;
  onInitFileError: (message: string) => void;
  onTmManifestFile: (text: string) => void;
}

const FILE_LABEL_CLASSES = "flex w-full flex-col gap-1.5 pl-2 text-sm";
const COLUMN_LEFT = "flex min-w-0 flex-1 flex-col gap-3 pl-4 pr-2 sm:pr-6";
const COLUMN_RIGHT =
  "flex min-w-0 flex-1 flex-col gap-3 border-t border-line pl-4 pt-6 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-8";

export function ManifestInitializer({
  wasmReady,
  onRulesFile,
  onInitFile,
  onInitFileError,
  onTmManifestFile,
}: ManifestInitializerProps) {
  return (
    <div className="mb-4 flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-0">
      <section className={COLUMN_LEFT} aria-labelledby="load-tm-heading">
        <h3 id="load-tm-heading" className="pl-2 text-sm font-medium">
          Manifest (.tm)
        </h3>
        <div className="flex flex-col gap-4">
          <label className={FILE_LABEL_CLASSES}>
            <input
              type="file"
              accept=".tm"
              disabled={!wasmReady}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onTmManifestFile(await file.text());
                }
              }}
            />
          </label>
        </div>
      </section>

      <section className={COLUMN_RIGHT} aria-labelledby="load-pair-heading">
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
                  onRulesFile(await file.text());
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
                  onInitFileError("Init file must be .yaml, .yml, or .json");
                  return;
                }

                onInitFile(await file.text(), format);
              }}
            />
          </label>
        </div>
      </section>
    </div>
  );
}
