import { describe, expect, it } from "vitest";
import {
  buildPocketPopupFeatures,
  POCKET_POPUP_HEIGHT,
  POCKET_POPUP_WIDTH,
} from "../utils/open-pocket-window";

describe("buildPocketPopupFeatures", () => {
  it("includes compact popup dimensions and resizable flags", () => {
    const features = buildPocketPopupFeatures();
    expect(features).toContain("popup=yes");
    expect(features).toContain(`width=${POCKET_POPUP_WIDTH}`);
    expect(features).toContain(`height=${POCKET_POPUP_HEIGHT}`);
    expect(features).toContain("resizable=yes");
  });

  it("positions the window near the right edge when screen width is provided", () => {
    const features = buildPocketPopupFeatures(1440, 0, 0);
    expect(features).toContain(`left=${1440 - POCKET_POPUP_WIDTH - 24}`);
    expect(features).toContain("top=48");
  });

  it("respects multi-monitor offsets via availLeft and availTop", () => {
    const features = buildPocketPopupFeatures(1920, 1920, 100);
    expect(features).toContain(`left=${1920 + 1920 - POCKET_POPUP_WIDTH - 24}`);
    expect(features).toContain("top=148");
  });

  it("omits left/top coordinates when screen width is narrower than the popup", () => {
    const features = buildPocketPopupFeatures(360);
    expect(features).not.toContain("left=");
    expect(features).not.toContain("top=");
  });
});
