import { parseTmRequirements as parseTmRequirementsWasm } from "../../pkg/tm_wasm.js";

export type LoadMode = "pair" | "tm";

export type TmInitRequirement =
  | { inline: true }
  | { inline: false; path: string };

export interface TmRequirements {
  rules: string;
  init: TmInitRequirement;
}

export function parseTmRequirements(manifest: string): TmRequirements {
  return JSON.parse(parseTmRequirementsWasm(manifest)) as TmRequirements;
}

export async function mergeUploadedFiles(
  existing: Record<string, string>,
  fileList: FileList,
): Promise<Record<string, string>> {
  const next = { ...existing };
  for (const file of Array.from(fileList)) {
    const text = await file.text();
    next[file.name] = text;

    if (file.webkitRelativePath.length > 0) {
      next[file.webkitRelativePath] = text;
    }
  }

  return next;
}

function hasVirtualFile(files: Record<string, string>, rel: string): boolean {
  if (files[rel]) {
    return true;
  }

  const base = rel.split(/[/\\]/).pop();
  if (base && files[base]) {
    return true;
  }

  return Object.keys(files).some(
    (key) => key.endsWith(`/${rel}`) || key.endsWith(`\\${rel}`),
  );
}

export function tmBundleReady(
  manifest: string,
  files: Record<string, string>,
): boolean {
  if (manifest.trim().length === 0) {
    return false;
  }

  let requirements: TmRequirements;
  try {
    requirements = parseTmRequirements(manifest);
  } catch {
    return false;
  }

  if (!hasVirtualFile(files, requirements.rules)) {
    return false;
  }

  if (!requirements.init.inline) {
    return hasVirtualFile(files, requirements.init.path);
  }

  return true;
}

export function pairBundleReady(rules: string, init: string): boolean {
  return rules.trim().length > 0 && init.trim().length > 0;
}

export function canLoadMachine(
  rules: string,
  init: string,
  manifest: string,
  files: Record<string, string>,
): boolean {
  return pairBundleReady(rules, init) || tmBundleReady(manifest, files);
}

/** Prefer `.tm` when that bundle is complete; otherwise rules + init. */
export function resolveLoadMode(
  rules: string,
  init: string,
  manifest: string,
  files: Record<string, string>,
): LoadMode | null {
  if (tmBundleReady(manifest, files)) {
    return "tm";
  }

  if (pairBundleReady(rules, init)) {
    return "pair";
  }

  return null;
}
