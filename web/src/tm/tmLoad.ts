import { parseTmRequirements as parseTmRequirementsWasm } from "../../pkg/tm_wasm.js";

import {
  initFormatFromFilename,
  isRulesCsvFilename,
  isTmManifestFilename,
} from "./format";

export type LoadMode = "init-rules" | "tm";

export type TmInitRequirement =
  { inline: true } | { inline: false; path: string };

export interface TmRequirements {
  rules: string;
  init: TmInitRequirement;
}

export function parseTmRequirements(manifest: string): TmRequirements {
  return JSON.parse(parseTmRequirementsWasm(manifest)) as TmRequirements;
}

export function filePathFromFile(file: File): string {
  const relative = file.webkitRelativePath;
  if (relative && relative.length > 0) {
    return relative;
  }

  return file.name;
}

export function uploadBasename(file: File): string {
  const path = filePathFromFile(file);
  const slash = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return slash >= 0 ? path.slice(slash + 1) : path;
}

const MANIFEST_BUNDLE_SUFFIXES = [".tm", ".csv", ".yaml", ".yml", ".json"];

export function isManifestBundleFilename(name: string): boolean {
  const lower = name.toLowerCase();
  return MANIFEST_BUNDLE_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

export type ManifestBundleUpload =
  | {
      ok: true;
      manifestText: string;
      manifestPath: string;
      companions: Record<string, string>;
    }
  | { ok: false; error: string };

export function supplementalUploadTexts(
  rules: string,
  rulesPath: string,
  init: string,
  initPath: string,
): Record<string, string> {
  let files: Record<string, string> = {};
  if (rules.trim().length > 0 && rulesPath.trim().length > 0) {
    files = mergeFileIntoMap(files, rulesPath, rules);
  }

  if (init.trim().length > 0 && initPath.trim().length > 0) {
    files = mergeFileIntoMap(files, initPath, init);
  }

  return files;
}

export async function readManifestBundleUpload(
  fileList: FileList,
  supplemental: Record<string, string> = {},
): Promise<ManifestBundleUpload> {
  const selected = Array.from(fileList);
  const tmFiles = selected.filter((file) =>
    isTmManifestFilename(uploadBasename(file)),
  );

  if (tmFiles.length === 0 || tmFiles.length > 1) {
    return { ok: false, error: "Include one and only one .tm manifest." };
  }

  const manifestFile = tmFiles[0];
  const manifestPath = filePathFromFile(manifestFile);
  const manifestText = await manifestFile.text();
  const companions = await mergeUploadedFiles(supplemental, fileList, {
    filterBasename: isManifestBundleFilename,
    manifestText,
    manifestPath,
  });

  const virtual = pullManifestReferencedIntoVirtual(
    manifestText,
    manifestPath,
    companions,
  );
  return { ok: true, manifestText, manifestPath, companions: virtual };
}

export const LOAD_INPUT_ERROR =
  "Choose a valid .tm manifest, or both a rules.csv and an init (.yaml, .yml, or .json) file.";

export function pathBasename(path: string): string {
  const norm = path.replace(/\\/g, "/");
  const slash = norm.lastIndexOf("/");
  return slash >= 0 ? norm.slice(slash + 1) : norm;
}

export function tmManifestReady(
  manifest: string,
  manifestPath: string,
): boolean {
  if (!manifestChosen(manifest)) {
    return false;
  }

  if (!isTmManifestFilename(pathBasename(manifestPath))) {
    return false;
  }

  try {
    parseTmRequirements(manifest);
    return true;
  } catch {
    return false;
  }
}

export function pairFilesReady(
  rules: string,
  init: string,
  rulesPath: string,
  initPath: string,
): boolean {
  if (!pairBundleReady(rules, init)) {
    return false;
  }

  if (!isRulesCsvFilename(pathBasename(rulesPath))) {
    return false;
  }

  return initFormatFromFilename(pathBasename(initPath)) !== null;
}

export function manifestBaseDir(manifestPath: string): string {
  const normalized = manifestPath.replace(/\\/g, "/");
  const slash = normalized.lastIndexOf("/");
  if (slash < 0) {
    return ".";
  }

  const base = normalized.slice(0, slash);
  return base.length > 0 ? base : ".";
}

export function resolveRelativePath(baseDir: string, rel: string): string {
  const norm = (path: string) => path.replace(/\\/g, "/");
  const relNorm = norm(rel);

  if (relNorm.startsWith("/")) {
    return relNorm;
  }

  const baseParts =
    baseDir === "."
      ? []
      : norm(baseDir)
          .split("/")
          .filter((part) => part.length > 0);
  const relParts = relNorm.split("/").filter((part) => part.length > 0);
  const out = [...baseParts];

  for (const part of relParts) {
    if (part === ".") {
      continue;
    }

    if (part === "..") {
      out.pop();
    } else {
      out.push(part);
    }
  }

  return out.length > 0 ? out.join("/") : ".";
}

function manifestReferencedBasenames(
  manifestText: string | undefined,
): Set<string> {
  const basenames = new Set<string>();
  if (!manifestText) {
    return basenames;
  }

  try {
    const requirements = parseTmRequirements(manifestText);
    basenames.add(pathBasename(requirements.rules));
    if (!requirements.init.inline) {
      basenames.add(pathBasename(requirements.init.path));
    }
  } catch {
    // parse errors surface later
  }

  return basenames;
}

async function ensureManifestReferencedUploadsRead(
  files: Record<string, string>,
  uploaded: File[],
  manifestText: string,
  manifestPath: string,
): Promise<Record<string, string>> {
  let next = files;
  let requirements: TmRequirements;
  try {
    requirements = parseTmRequirements(manifestText);
  } catch {
    return next;
  }

  const refs = [requirements.rules];
  if (!requirements.init.inline) {
    refs.push(requirements.init.path);
  }

  for (const rel of refs) {
    if (virtualTextForManifestRef(next, rel, manifestPath)) {
      continue;
    }

    const base = pathBasename(rel);
    const file = uploaded.find(
      (candidate) =>
        uploadBasename(candidate).toLowerCase() === base.toLowerCase(),
    );

    if (!file) {
      continue;
    }

    next = mergeFileIntoMap(next, filePathFromFile(file), await file.text());
  }

  return next;
}

export async function mergeUploadedFiles(
  existing: Record<string, string>,
  fileList: FileList,
  options?: {
    filterBasename?: (name: string) => boolean;
    manifestText?: string;
    manifestPath?: string;
  },
): Promise<Record<string, string>> {
  let next = { ...existing };
  const uploaded = Array.from(fileList);
  const referencedBasenames = manifestReferencedBasenames(
    options?.manifestText,
  );

  const shouldMergeUpload = (basename: string) => {
    if (!options?.filterBasename) {
      return true;
    }

    if (options.filterBasename(basename)) {
      return true;
    }

    return referencedBasenames.has(basename);
  };

  for (const file of uploaded) {
    const base = uploadBasename(file);
    if (!shouldMergeUpload(base)) {
      continue;
    }

    next = mergeFileIntoMap(next, filePathFromFile(file), await file.text());
  }

  if (options?.manifestText && options.manifestPath) {
    next = await ensureManifestReferencedUploadsRead(
      next,
      uploaded,
      options.manifestText,
      options.manifestPath,
    );
  }

  return next;
}

export function mergeFileIntoMap(
  files: Record<string, string>,
  path: string,
  text: string,
): Record<string, string> {
  const next = { ...files };
  registerVirtualFile(next, path, text);
  return next;
}

function registerVirtualFile(
  files: Record<string, string>,
  path: string,
  text: string,
): void {
  const norm = path.replace(/\\/g, "/");
  files[norm] = text;

  const base = norm.split("/").pop();
  if (base && base !== norm) {
    files[base] = text;
  }
}

function manifestRefCandidates(rel: string, manifestPath: string): Set<string> {
  const base = manifestBaseDir(manifestPath);
  const candidates = new Set([
    rel.replace(/\\/g, "/"),
    resolveRelativePath(base, rel),
    pathBasename(rel),
  ]);
  return candidates;
}

function virtualFileMatchesRef(key: string, candidates: Set<string>): boolean {
  const keyNorm = key.replace(/\\/g, "/");
  if (candidates.has(keyNorm)) {
    return true;
  }

  const keyBase = pathBasename(keyNorm);
  if (candidates.has(keyBase)) {
    return true;
  }

  for (const candidate of candidates) {
    if (keyNorm.endsWith(`/${candidate}`)) {
      return true;
    }
  }

  return false;
}

export function virtualTextForManifestRef(
  files: Record<string, string>,
  rel: string,
  manifestPath: string,
): string | undefined {
  const candidates = manifestRefCandidates(rel, manifestPath);
  for (const [key, text] of Object.entries(files)) {
    if (virtualFileMatchesRef(key, candidates)) {
      return text;
    }
  }

  return undefined;
}

/** Registers manifest-referenced rules/init at paths relative to the `.tm` file. */
export function pullManifestReferencedIntoVirtual(
  manifest: string,
  manifestPath: string,
  files: Record<string, string>,
): Record<string, string> {
  let requirements: TmRequirements;
  try {
    requirements = parseTmRequirements(manifest);
  } catch {
    return { ...files };
  }

  const next = { ...files };
  const base = manifestBaseDir(manifestPath);

  const pullRef = (rel: string) => {
    const text = virtualTextForManifestRef(next, rel, manifestPath);
    if (text === undefined) {
      return;
    }

    const resolved = resolveRelativePath(base, rel);
    registerVirtualFile(next, resolved, text);
    registerVirtualFile(next, rel.replace(/\\/g, "/"), text);
  };

  pullRef(requirements.rules);
  if (!requirements.init.inline) {
    pullRef(requirements.init.path);
  }

  return next;
}

function hasVirtualFile(
  files: Record<string, string>,
  rel: string,
  manifestPath: string,
): boolean {
  const candidates = manifestRefCandidates(rel, manifestPath);
  for (const key of Object.keys(files)) {
    if (virtualFileMatchesRef(key, candidates)) {
      return true;
    }
  }

  return false;
}

export function pairBundleReady(rules: string, init: string): boolean {
  return rules.trim().length > 0 && init.trim().length > 0;
}

export function manifestChosen(manifest: string): boolean {
  return manifest.trim().length > 0;
}

/** Rules/init picked in the pair section can satisfy manifest paths relative to the `.tm` file. */
export function augmentTmFiles(
  manifest: string,
  manifestPath: string,
  files: Record<string, string>,
  rules: string,
  init: string,
): Record<string, string> {
  if (!manifestChosen(manifest)) {
    return files;
  }

  let requirements: TmRequirements;
  try {
    requirements = parseTmRequirements(manifest);
  } catch {
    return files;
  }

  const next = { ...files };
  const base = manifestBaseDir(manifestPath);

  if (
    rules.trim().length > 0 &&
    !hasVirtualFile(next, requirements.rules, manifestPath)
  ) {
    registerVirtualFile(
      next,
      resolveRelativePath(base, requirements.rules),
      rules,
    );
  }

  if (!requirements.init.inline) {
    const initPath = requirements.init.path;
    if (
      init.trim().length > 0 &&
      !hasVirtualFile(next, initPath, manifestPath)
    ) {
      registerVirtualFile(next, resolveRelativePath(base, initPath), init);
    }
  }

  return pullManifestReferencedIntoVirtual(manifest, manifestPath, next);
}

export interface TmBundleRulesResolution {
  virtual: Record<string, string>;
  rulesText: string;
  rulesPath: string;
}

/** Virtual file map for `fromTm`, plus rules text/path aligned with the manifest `rules` ref. */
export function resolvedTmBundleRules(
  manifest: string,
  manifestPath: string,
  files: Record<string, string>,
  rules: string,
  init: string,
): TmBundleRulesResolution {
  const virtual = augmentTmFiles(manifest, manifestPath, files, rules, init);
  const requirements = parseTmRequirements(manifest);
  const rulesPath = resolveRelativePath(
    manifestBaseDir(manifestPath),
    requirements.rules,
  );
  const rulesText =
    virtualTextForManifestRef(virtual, requirements.rules, manifestPath) ??
    rules.trim();

  return { virtual, rulesText, rulesPath };
}

/** Virtual files (manifest companions plus optional rules/init picks) satisfy manifest paths. */
export function tmBundleSatisfied(
  manifest: string,
  manifestPath: string,
  files: Record<string, string>,
  rules: string,
  init: string,
): boolean {
  if (!tmManifestReady(manifest, manifestPath)) {
    return false;
  }

  let requirements: TmRequirements;
  try {
    requirements = parseTmRequirements(manifest);
  } catch {
    return false;
  }

  const virtual = pullManifestReferencedIntoVirtual(
    manifest,
    manifestPath,
    augmentTmFiles(manifest, manifestPath, files, rules, init),
  );

  if (!hasVirtualFile(virtual, requirements.rules, manifestPath)) {
    return false;
  }

  if (
    !requirements.init.inline &&
    !hasVirtualFile(virtual, requirements.init.path, manifestPath)
  ) {
    return false;
  }

  return true;
}

export function tmBundleMissingMessage(
  manifest: string,
  manifestPath: string,
  files: Record<string, string>,
  rules: string,
  init: string,
): string | null {
  if (!tmManifestReady(manifest, manifestPath)) {
    return null;
  }

  let requirements: TmRequirements;
  try {
    requirements = parseTmRequirements(manifest);
  } catch {
    return null;
  }

  const virtual = pullManifestReferencedIntoVirtual(
    manifest,
    manifestPath,
    augmentTmFiles(manifest, manifestPath, files, rules, init),
  );

  const missing: string[] = [];
  if (!hasVirtualFile(virtual, requirements.rules, manifestPath)) {
    missing.push(requirements.rules);
  }

  if (
    !requirements.init.inline &&
    !hasVirtualFile(virtual, requirements.init.path, manifestPath)
  ) {
    missing.push(requirements.init.path);
  }

  if (missing.length === 0) {
    return null;
  }

  const quoted = missing.map((path) => `'${path}'`).join(", ");
  return `.tm manifest: ${quoted} not found in the chosen folder; choose the folder containing them, or select via rules and init.`;
}

export function canLoadMachine(
  rules: string,
  init: string,
  rulesPath: string,
  initPath: string,
  manifest: string,
  manifestPath: string,
  tmFiles: Record<string, string> = {},
): boolean {
  return (
    tmBundleSatisfied(manifest, manifestPath, tmFiles, rules, init) ||
    pairFilesReady(rules, init, rulesPath, initPath)
  );
}

export function resolveLoadMode(
  rules: string,
  init: string,
  rulesPath: string,
  initPath: string,
  manifest: string,
  manifestPath: string,
  tmFiles: Record<string, string> = {},
): LoadMode | null {
  if (tmBundleSatisfied(manifest, manifestPath, tmFiles, rules, init)) {
    return "tm";
  }

  if (pairFilesReady(rules, init, rulesPath, initPath)) {
    return "init-rules";
  }

  return null;
}
