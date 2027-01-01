import { describe, expect, it } from "vitest";

import { activityBannerVariant } from "./activityBannerVariant";

describe("activityBannerVariant", () => {
  it("uses green for play and rewind", () => {
    expect(activityBannerVariant("Play")).toBe("success");
    expect(activityBannerVariant("Rewind")).toBe("success");
  });

  it("uses blue for step and back", () => {
    expect(activityBannerVariant("Step")).toBe("accent");
    expect(activityBannerVariant("Back")).toBe("accent");
  });

  it("uses amber for halt", () => {
    expect(activityBannerVariant("Halt")).toBe("halt");
  });

  it("uses grey for reset and other labels", () => {
    expect(activityBannerVariant("Reset")).toBe("muted");
    expect(activityBannerVariant("Pause")).toBe("muted");
  });
});
