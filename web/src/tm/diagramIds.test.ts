import { describe, expect, it } from "vitest";

import { DEFAULT_BLANK_SYMBOL, DOT_BLANK_SYMBOL } from "../constants";

import { diagramEdgeId } from "./diagramIds";

describe("diagramEdgeId", () => {
  it("uses middle dot for blank reads", () => {
    const edgeId = `tm-edge:flip:${DOT_BLANK_SYMBOL}`;
    expect(diagramEdgeId("flip", DOT_BLANK_SYMBOL)).toBe(edgeId);
    expect(diagramEdgeId("flip", "")).toBe(edgeId);
    expect(diagramEdgeId("flip", DEFAULT_BLANK_SYMBOL)).toBe(edgeId);

    const edgeId1 = "tm-edge:flip:1";
    expect(diagramEdgeId("flip", "1")).toBe(edgeId1);
  });
});
