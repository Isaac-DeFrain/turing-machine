import { describe, expect, it, vi } from "vitest";

vi.mock("../../pkg/tm_wasm.js", () => ({
  parseTmRequirements: (manifest: string) => {
    const inlineInit =
      manifest.includes("inline:") || /\ninit:\s*\n\s+state:/.test(manifest);
    return JSON.stringify({
      rules: "rules.csv",
      init: inlineInit
        ? { inline: true }
        : { inline: false, path: "init.yaml" },
    });
  },
}));

import {
  augmentTmFiles,
  canLoadMachine,
  manifestBaseDir,
  mergeFileIntoMap,
  pullManifestReferencedIntoVirtual,
  readManifestBundleUpload,
  resolveLoadMode,
  resolveRelativePath,
  resolvedTmBundleRules,
  tmBundleSatisfied,
} from "./tmLoad";

function mockFileList(files: File[]): FileList {
  return {
    length: files.length,
    item: (index: number) => files[index] ?? null,
    [Symbol.iterator]: function* () {
      yield* files;
    },
  } as FileList;
}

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

  it("treats ./rules.csv and rules.csv the same relative to the manifest", () => {
    const base = manifestBaseDir("examples/busy_beaver_3/busy_beaver_3.tm");
    expect(resolveRelativePath(base, "./rules.csv")).toBe(
      resolveRelativePath(base, "rules.csv"),
    );
    expect(resolveRelativePath(base, "rules.csv")).toBe(
      "examples/busy_beaver_3/rules.csv",
    );
    expect(resolveRelativePath(".", "./rules.csv")).toBe(
      resolveRelativePath(".", "rules.csv"),
    );
  });
});

describe("readManifestBundleUpload", () => {
  it("requires a .tm file in the selection", async () => {
    const list = mockFileList([
      new File(["a,b"], "rules.csv", { type: "text/csv" }),
    ]);

    const result = await readManifestBundleUpload(list);
    expect(result).toEqual({
      ok: false,
      error: "Include one and only one .tm manifest.",
    });
  });

  it("rejects multiple .tm manifests", async () => {
    const list = mockFileList([
      new File(["rules: a"], "one.tm", { type: "text/yaml" }),
      new File(["rules: b"], "two.tm", { type: "text/yaml" }),
    ]);

    const result = await readManifestBundleUpload(list);
    expect(result).toEqual({
      ok: false,
      error: "Include one and only one .tm manifest.",
    });
  });

  it("keeps .tm as manifest and filters unrelated uploads", async () => {
    const manifest = new File(
      ["rules: rules.csv\ninit: init.yaml\n"],
      "machine.tm",
      { type: "text/yaml" },
    );
    const rules = new File(["head,a\n"], "rules.csv", { type: "text/csv" });
    const noise = new File(["dot"], "graph.dot", { type: "text/plain" });
    const list = mockFileList([manifest, rules, noise]);

    const result = await readManifestBundleUpload(list);
    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.manifestPath).toBe("machine.tm");
    expect(result.manifestText).toContain("rules.csv");
    expect(result.companions["rules.csv"]).toBe("head,a\n");
    expect(result.companions["graph.dot"]).toBeUndefined();
  });

  it("pulls referenced files onto manifest-relative virtual paths", async () => {
    const manifest = new File(["rules: rules.csv\ninit: init.yaml\n"], "a.tm", {
      type: "text/yaml",
    });
    Object.defineProperty(manifest, "webkitRelativePath", {
      value: "machine/a.tm",
    });
    const rules = new File(["head,a\n"], "rules.csv", { type: "text/csv" });
    Object.defineProperty(rules, "webkitRelativePath", {
      value: "machine/rules.csv",
    });
    const init = new File(["state: s\n"], "init.yaml", { type: "text/yaml" });
    Object.defineProperty(init, "webkitRelativePath", {
      value: "machine/init.yaml",
    });
    const list = mockFileList([manifest, rules, init]);

    const result = await readManifestBundleUpload(list);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.companions["machine/rules.csv"]).toBe("head,a\n");
    expect(result.companions["machine/init.yaml"]).toBe("state: s\n");
  });
});

describe("pullManifestReferencedIntoVirtual", () => {
  const manifest = `rules: rules.csv
init: init.yaml
`;

  it("maps basename uploads onto paths next to the manifest", () => {
    let files: Record<string, string> = {};
    files = mergeFileIntoMap(files, "rules.csv", "csv");
    files = mergeFileIntoMap(files, "init.yaml", "yaml");

    const next = pullManifestReferencedIntoVirtual(
      manifest,
      "machine/a.tm",
      files,
    );

    expect(next["machine/rules.csv"]).toBe("csv");
    expect(next["machine/init.yaml"]).toBe("yaml");
    expect(next["rules.csv"]).toBe("csv");
  });
});

describe("canLoadMachine", () => {
  const manifest = `rules: rules.csv
init: init.yaml
`;

  it("requires referenced files for a .tm manifest", () => {
    expect(canLoadMachine("", "", "", "", manifest, "machine/a.tm", {})).toBe(
      false,
    );
    expect(resolveLoadMode("", "", "", "", manifest, "machine/a.tm", {})).toBe(
      null,
    );

    const companions = augmentTmFiles(
      manifest,
      "machine/a.tm",
      {},
      "head,a\n",
      "state: s\n",
    );
    expect(
      canLoadMachine("", "", "", "", manifest, "machine/a.tm", companions),
    ).toBe(true);
    expect(
      resolveLoadMode("", "", "", "", manifest, "machine/a.tm", companions),
    ).toBe("tm");
  });

  it("allows inline init when only rules are provided", () => {
    const inlineManifest = `rules: rules.csv
init:
  state: s
`;
    let files: Record<string, string> = {};
    files = mergeFileIntoMap(files, "machine/rules.csv", "head,a\n");
    expect(
      tmBundleSatisfied(inlineManifest, "machine/a.tm", files, "", ""),
    ).toBe(true);
  });

  it("allows rules.csv and init when both paths and contents are set", () => {
    expect(
      canLoadMachine(
        "head,a\n",
        "state: s\n",
        "rules.csv",
        "init.yaml",
        "",
        "",
      ),
    ).toBe(true);
    expect(
      resolveLoadMode(
        "head,a\n",
        "state: s\n",
        "rules.csv",
        "init.yaml",
        "",
        "",
      ),
    ).toBe("init-rules");
  });

  it("rejects a lone rules file or invalid manifest path", () => {
    expect(canLoadMachine("head,a\n", "", "rules.csv", "", "", "")).toBe(false);
    expect(canLoadMachine("", "", "", "", manifest, "machine/a.yaml")).toBe(
      false,
    );
  });
});

describe("resolvedTmBundleRules", () => {
  const manifest = `rules: rules.csv
init: init.yaml
`;

  it("returns rules from manifest-relative virtual paths", () => {
    let files: Record<string, string> = {};
    files = mergeFileIntoMap(files, "rules.csv", "head,a\n");

    const resolved = resolvedTmBundleRules(
      manifest,
      "machine/a.tm",
      files,
      "",
      "",
    );

    expect(resolved.rulesPath).toBe("machine/rules.csv");
    expect(resolved.rulesText).toBe("head,a\n");
    expect(resolved.virtual["machine/rules.csv"]).toBe("head,a\n");
  });

  it("prefers companion upload over empty pair-picker rules text", () => {
    let files: Record<string, string> = {};
    files = mergeFileIntoMap(files, "machine/rules.csv", "from upload\n");

    const resolved = resolvedTmBundleRules(
      manifest,
      "machine/a.tm",
      files,
      "stale",
      "",
    );

    expect(resolved.rulesText).toBe("from upload\n");
    expect(resolved.virtual["machine/rules.csv"]).toBe("from upload\n");
  });

  it("falls back to pair-picker rules text when the virtual map only has that", () => {
    const resolved = resolvedTmBundleRules(
      manifest,
      "machine/a.tm",
      {},
      "head,a\n",
      "state: s\n",
    );

    expect(resolved.rulesText).toBe("head,a\n");
    expect(resolved.rulesPath).toBe("machine/rules.csv");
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
