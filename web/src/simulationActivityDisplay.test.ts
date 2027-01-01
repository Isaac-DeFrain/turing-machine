import { describe, expect, it } from "vitest";

import { simulationActivityDisplay } from "./simulationActivityDisplay";

describe("simulationActivityDisplay", () => {
  const idle = {
    playing: false,
    unwinding: false,
    halted: false,
    flashLabel: null,
    flashVisible: false,
    flashPulse: 0,
  };

  it("shows persistent Play while playing", () => {
    const result = simulationActivityDisplay({ ...idle, playing: true });
    expect(result.label).toBe("Play");
    expect(result.visible).toBe(true);
    expect(result.persistent).toBe(true);
    expect(result.reactKey).toBe("play");
  });

  it("shows persistent Rewind while unwinding", () => {
    const result = simulationActivityDisplay({ ...idle, unwinding: true });
    expect(result.label).toBe("Rewind");
    expect(result.persistent).toBe(true);
    expect(result.reactKey).toBe("rewind");
  });

  it("shows persistent Halt when halted", () => {
    const result = simulationActivityDisplay({ ...idle, halted: true });
    expect(result.label).toBe("Halt");
    expect(result.persistent).toBe(true);
    expect(result.reactKey).toBe("halt");
  });

  it("flashes Step with fade visibility", () => {
    const result = simulationActivityDisplay({
      ...idle,
      flashLabel: "Step",
      flashVisible: true,
      flashPulse: 3,
    });
    expect(result.label).toBe("Step");
    expect(result.visible).toBe(true);
    expect(result.persistent).toBe(false);
    expect(result.reactKey).toBe(3);
  });

  it("returns null label when idle", () => {
    expect(simulationActivityDisplay(idle).label).toBeNull();
  });
});
