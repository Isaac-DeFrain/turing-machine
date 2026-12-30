import type { Dirent } from "node:fs";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { BUNDLED_EXAMPLES } from "./bundledExamples";

const examplesRoot = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../examples",
);

function listExampleDirNames(): string[] {
  return readdirSync(examplesRoot, { withFileTypes: true })
    .filter((entry: Dirent) => entry.isDirectory())
    .map((entry: Dirent) => entry.name)
    .sort();
}

describe("bundledExamples", () => {
  it("bundles every machine under examples/", () => {
    const onDisk = listExampleDirNames();
    const bundled = [...BUNDLED_EXAMPLES.map((example) => example.id)].sort();

    expect(bundled).toEqual(onDisk);
  });

  it("uses unique example ids", () => {
    const ids = BUNDLED_EXAMPLES.map((example) => example.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
