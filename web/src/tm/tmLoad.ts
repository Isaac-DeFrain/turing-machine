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

export function filePathFromFile(file: File): string {
  if (file.webkitRelativePath.length > 0) {
    return file.webkitRelativePath;
  }

  return file.name;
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

export async function mergeUploadedFiles(
  existing: Record<string, string>,
  fileList: FileList,
): Promise<Record<string, string>> {
  let next = { ...existing };
  for (const file of Array.from(fileList)) {
    next = mergeFileIntoMap(next, filePathFromFile(file), await file.text());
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

function hasVirtualFile(
  files: Record<string, string>,
  rel: string,
  manifestPath: string,
): boolean {
  const base = manifestBaseDir(manifestPath);
  const candidates = new Set([
    rel,
    rel.replace(/\\/g, "/"),
    resolveRelativePath(base, rel),
  ]);
  const baseName = rel.split(/[/\\]/).pop();
  if (baseName) {
    candidates.add(baseName);
  }

  for (const key of Object.keys(files)) {
    const keyNorm = key.replace(/\\/g, "/");
    for (const candidate of candidates) {
      if (keyNorm === candidate || keyNorm.endsWith(`/${candidate}`)) {
        return true;
      }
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

  return next;
}

export function canLoadMachine(
  rules: string,
  init: string,
  manifest: string,
  _files: Record<string, string>,
): boolean {
  return pairBundleReady(rules, init) || manifestChosen(manifest);
}

/** Use manifest when present; otherwise rules + init. */
export function resolveLoadMode(
  rules: string,
  init: string,
  manifest: string,
  _files: Record<string, string>,
): LoadMode | null {
  if (manifestChosen(manifest)) {
    return "tm";
  }

  if (pairBundleReady(rules, init)) {
    return "pair";
  }

  return null;
}
