import { useCallback, useState } from "react";

import { WasmMachine } from "../../pkg/tm_wasm.js";

import { bundledExampleById } from "../tm/bundledExamples";
import { formatWasmError } from "../tm/format";
import {
  canLoadMachine,
  LOAD_INPUT_ERROR,
  mergeFileIntoMap,
  readManifestBundleUpload,
  resolvedTmBundleRules,
  resolveLoadMode,
  supplementalUploadTexts,
  tmBundleMissingMessage,
} from "../tm/tmLoad";
import type { ManifestBundleUpload } from "../tm/tmLoad";
import type { InitFormat } from "../tm/types";

interface UseMachineLoadOptions {
  wasmReady: boolean;
  bindMachine: (machine: WasmMachine) => void;
  clearSimulationView: () => void;
}

export function useMachineLoad({
  wasmReady,
  bindMachine,
  clearSimulationView,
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

  const loadFromFiles = useCallback(() => {
    setLoadError(null);
    try {
      const mode = resolveLoadMode(
        rulesText,
        initText,
        rulesPath,
        initPath,
        tmManifest,
        tmManifestPath,
        tmFiles,
      );

      if (!mode) {
        throw new Error(LOAD_INPUT_ERROR);
      }

      if (mode === "init-rules") {
        bindMachine(new WasmMachine(rulesText, initText, initFormat));
        return;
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
        WasmMachine.fromTm(tmManifest, tmManifestPath, JSON.stringify(virtual)),
      );
    } catch (err) {
      clearSimulationView();
      setLoadError(formatWasmError(err));
    }
  }, [
    bindMachine,
    clearSimulationView,
    initFormat,
    initPath,
    initText,
    rulesPath,
    rulesText,
    tmFiles,
    tmManifest,
    tmManifestPath,
  ]);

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
      setLoadError(null);

      try {
        bindMachine(
          new WasmMachine(example.rules, example.init, example.initFormat),
        );
      } catch (err) {
        clearSimulationView();
        setLoadError(formatWasmError(err));
      }
    },
    [bindMachine, clearManifestSelection, clearSimulationView],
  );

  const canInitialize =
    wasmReady &&
    canLoadMachine(
      rulesText,
      initText,
      rulesPath,
      initPath,
      tmManifest,
      tmManifestPath,
      tmFiles,
    );

  return {
    loadError,
    canInitialize,
    loadFromFiles,
    loadExample,
    onRulesFile: (text: string, path: string) => {
      setRulesText(text);
      setRulesPath(path);
      setTmFiles((prev) => mergeFileIntoMap(prev, path, text));
      setLoadError(null);
    },
    onInitFile: (text: string, format: InitFormat, path: string) => {
      setInitText(text);
      setInitPath(path);
      setInitFormat(format);
      setTmFiles((prev) => mergeFileIntoMap(prev, path, text));
      setLoadError(null);
    },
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
