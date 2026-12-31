import { describe, expect, it, vi } from "vitest";

vi.mock("../../pkg/tm_wasm.js", () => ({
  parseTmRequirements: (manifest: string) =>
    JSON.stringify({
      rules: "rules.csv",
      init: manifest.includes("inline:")
        ? { inline: true }
        : { inline: false, path: "init.yaml" },
    }),
}));

import {
  augmentTmFiles,
  manifestBaseDir,
  mergeFileIntoMap,
  resolveRelativePath,
} from "./tmLoad";

describe("manifestBaseDir", () => {
  it("uses the parent directory of the manifest path", () => {
    expect(manifestBaseDir("machine/a.tm")).toBe("machine");
    expect(manifestBaseDir("examples/busy_beaver_3/busy_beaver_3.tm")).toBe(
      "examples/busy_beaver_3",
    );
  });

  it("falls back to . for a bare filename", () => {
    expect(manifestBaseDir("a.tm")).toBe(".");
  });
});

describe("resolveRelativePath", () => {
  it("resolves rules and init next to the manifest", () => {
    const base = manifestBaseDir("machine/a.tm");
    expect(resolveRelativePath(base, "rules.csv")).toBe("machine/rules.csv");
    expect(resolveRelativePath(base, "init.yaml")).toBe("machine/init.yaml");
    expect(resolveRelativePath(base, "init.json")).toBe("machine/init.json");
  });

  it("handles ./ prefixes like busy_beaver_3.tm", () => {
    const base = manifestBaseDir("examples/busy_beaver_3/busy_beaver_3.tm");
    expect(resolveRelativePath(base, "./rules.csv")).toBe(
      "examples/busy_beaver_3/rules.csv",
    );
  });
});

describe("augmentTmFiles", () => {
  const manifest = `rules: rules.csv
init: init.yaml
`;

  it("places pair-picker rules/init at paths relative to the manifest directory", () => {
    const files = augmentTmFiles(
      manifest,
      "machine/a.tm",
      {},
      "head,a\n",
      "state: s\n",
    );

    expect(files["machine/rules.csv"]).toBe("head,a\n");
    expect(files["machine/init.yaml"]).toBe("state: s\n");
  });

  it("does not overwrite companion files already under the manifest directory", () => {
    let files: Record<string, string> = {};
    files = mergeFileIntoMap(files, "machine/rules.csv", "from upload");
    files = mergeFileIntoMap(files, "machine/init.yaml", "state: x");

    const next = augmentTmFiles(
      manifest,
      "machine/a.tm",
      files,
      "other",
      "other",
    );
    expect(next["machine/rules.csv"]).toBe("from upload");
    expect(next["machine/init.yaml"]).toBe("state: x");
  });
});
