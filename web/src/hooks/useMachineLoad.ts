import { useCallback, useState } from "react";

import { WasmMachine } from "../../pkg/tm_wasm.js";

import { bundledExampleById } from "../tm/bundledExamples";
import { formatWasmError } from "../tm/format";
import {
  LOAD_INPUT_ERROR,
  mergeFileIntoMap,
  pairFilesReady,
  readManifestBundleUpload,
  resolvedTmBundleRules,
  supplementalUploadTexts,
  tmBundleMissingMessage,
  tmBundleSatisfied,
} from "../tm/tmLoad";
import type { LoadMode, ManifestBundleUpload } from "../tm/tmLoad";
import type { InitFormat } from "../tm/types";

interface UseMachineLoadOptions {
  wasmReady: boolean;
  bindMachine: (machine: WasmMachine) => void;
  clearSimulationView: () => void;
  onMachineLoaded?: () => void;
}

export function useMachineLoad({
  wasmReady,
  bindMachine,
  clearSimulationView,
  onMachineLoaded,
}: UseMachineLoadOptions) {
  const [rulesText, setRulesText] = useState("");
  const [rulesPath, setRulesPath] = useState("");
  const [initText, setInitText] = useState("");
  const [initPath, setInitPath] = useState("");
  const [initFormat, setInitFormat] = useState<InitFormat>("yaml");
  const [tmManifest, setTmManifest] = useState("");
  const [tmManifestPath, setTmManifestPath] = useState("");
  const [tmFiles, setTmFiles] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pairRulesPicked, setPairRulesPicked] = useState(false);
  const [pairInitPicked, setPairInitPicked] = useState(false);
  const [pairFileInputsKey, setPairFileInputsKey] = useState(0);

  const clearPairFilePicks = useCallback(() => {
    setPairRulesPicked(false);
    setPairInitPicked(false);
    setPairFileInputsKey((key) => key + 1);
  }, []);

  const clearManifestSelection = useCallback(() => {
    setTmManifest("");
    setTmManifestPath("");
    setTmFiles({});
  }, []);

  const loadTmBundle = useCallback(
    async (fileList: FileList): Promise<ManifestBundleUpload> => {
      return readManifestBundleUpload(
        fileList,
        supplementalUploadTexts(rulesText, rulesPath, initText, initPath),
      );
    },
    [rulesText, rulesPath, initText, initPath],
  );

  const runLoad = useCallback(
    (mode: LoadMode) => {
      setLoadError(null);
      try {
        if (mode === "init-rules") {
          if (
            !pairRulesPicked ||
            !pairInitPicked ||
            !pairFilesReady(rulesText, initText, rulesPath, initPath)
          ) {
            throw new Error(LOAD_INPUT_ERROR);
          }

          bindMachine(new WasmMachine(rulesText, initText, initFormat));
          onMachineLoaded?.();
          return;
        }

        if (
          !tmBundleSatisfied(
            tmManifest,
            tmManifestPath,
            tmFiles,
            rulesText,
            initText,
          )
        ) {
          throw new Error(LOAD_INPUT_ERROR);
        }

        const {
          virtual,
          rulesText: resolvedRules,
          rulesPath: resolvedRulesPath,
        } = resolvedTmBundleRules(
          tmManifest,
          tmManifestPath,
          tmFiles,
          rulesText,
          initText,
        );

        if (!resolvedRules) {
          throw new Error(LOAD_INPUT_ERROR);
        }

        setRulesText(resolvedRules);
        setRulesPath(resolvedRulesPath);
        bindMachine(
          WasmMachine.fromTm(
            tmManifest,
            tmManifestPath,
            JSON.stringify(virtual),
          ),
        );
        onMachineLoaded?.();
      } catch (err) {
        clearSimulationView();
        setLoadError(formatWasmError(err));
      }
    },
    [
      bindMachine,
      clearSimulationView,
      onMachineLoaded,
      pairInitPicked,
      pairRulesPicked,
      initFormat,
      initPath,
      initText,
      rulesPath,
      rulesText,
      tmFiles,
      tmManifest,
      tmManifestPath,
    ],
  );

  const loadFromTmBundle = useCallback(() => runLoad("tm"), [runLoad]);
  const loadFromPair = useCallback(() => runLoad("init-rules"), [runLoad]);
  const loadExample = useCallback(
    (exampleId: string) => {
      const example = bundledExampleById(exampleId);
      if (!example) {
        setLoadError(`Unknown example: ${exampleId}`);
        return;
      }

      setRulesText(example.rules);
      setRulesPath("rules.csv");
      setInitText(example.init);
      setInitPath(example.initFormat === "json" ? "init.json" : "init.yaml");
      setInitFormat(example.initFormat);
      clearManifestSelection();
      clearPairFilePicks();
      setLoadError(null);

      try {
        bindMachine(
          new WasmMachine(example.rules, example.init, example.initFormat),
        );
        onMachineLoaded?.();
      } catch (err) {
        clearSimulationView();
        setLoadError(formatWasmError(err));
      }
    },
    [
      bindMachine,
      clearManifestSelection,
      clearPairFilePicks,
      clearSimulationView,
      onMachineLoaded,
    ],
  );

  const canInitializeTm =
    wasmReady &&
    tmBundleSatisfied(tmManifest, tmManifestPath, tmFiles, rulesText, initText);

  const canInitializePair =
    wasmReady &&
    pairRulesPicked &&
    pairInitPicked &&
    pairFilesReady(rulesText, initText, rulesPath, initPath);

  const onRulesFile = useCallback(
    (text: string, path: string) => {
      setPairRulesPicked(true);
      setRulesText(text);
      setRulesPath(path);
      setTmFiles((prev) => mergeFileIntoMap(prev, path, text));
      setLoadError(null);

      if (!pairInitPicked) {
        setInitText("");
        setInitPath("");
      }
    },
    [pairInitPicked],
  );

  const onInitFile = useCallback(
    (text: string, format: InitFormat, path: string) => {
      setPairInitPicked(true);
      setInitText(text);
      setInitPath(path);
      setInitFormat(format);
      setTmFiles((prev) => mergeFileIntoMap(prev, path, text));
      setLoadError(null);

      if (!pairRulesPicked) {
        setRulesText("");
        setRulesPath("");
      }
    },
    [pairRulesPicked],
  );

  return {
    loadError,
    canInitializeTm,
    canInitializePair,
    pairFileInputsKey,
    loadFromTmBundle,
    loadFromPair,
    loadExample,
    onRulesFile,
    onInitFile,
    loadTmBundle,
    onInitFileError: setLoadError,
    onTmManifestFile: (text: string, path: string) => {
      setTmManifest(text);
      setTmManifestPath(path);
      setLoadError(null);
    },
    onTmCompanionFiles: (files: Record<string, string>) => {
      setTmFiles(files);
      setLoadError(null);
    },
    onTmBundleLoaded: (
      text: string,
      path: string,
      files: Record<string, string>,
    ) => {
      clearPairFilePicks();
      setTmManifest(text);
      setTmManifestPath(path);

      const {
        virtual,
        rulesText: resolvedRules,
        rulesPath: resolvedRulesPath,
      } = resolvedTmBundleRules(text, path, files, rulesText, initText);
      setTmFiles(virtual);

      if (resolvedRules) {
        setRulesText(resolvedRules);
        setRulesPath(resolvedRulesPath);
      }

      setLoadError(
        tmBundleMissingMessage(
          text,
          path,
          virtual,
          resolvedRules || rulesText,
          initText,
        ),
      );
    },
  };
}
