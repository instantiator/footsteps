import { describe, expect, it } from "vitest";
import { isPlayerScaling, playerScalingOfText, textOfPlayerScaling } from "../src/components/camera/PlayerScaling";

describe("player scaling", () => {
  it("reads what the player typed, within the config's ranges", () => {
    expect(playerScalingOfText({ playerScale: "0.6", motionGain: "1" })).toEqual({ playerScale: 0.6, motionGain: 1 });
    expect(playerScalingOfText({ playerScale: "0.1", motionGain: "1" })).toBe("invalid");
    expect(playerScalingOfText({ playerScale: "1", motionGain: "5" })).toBe("invalid");
    expect(playerScalingOfText({ playerScale: "", motionGain: "1" })).toBe("invalid");
  });

  it("turns a scaling into text and back", () => {
    const scaling = { playerScale: 0.75, motionGain: 1.5 };
    expect(playerScalingOfText(textOfPlayerScaling(scaling))).toEqual(scaling);
  });

  it("accepts only both factors, as numbers in range", () => {
    expect(isPlayerScaling({ playerScale: 1, motionGain: 1 })).toBe(true);
    expect(isPlayerScaling({ playerScale: 1 })).toBe(false);
    expect(isPlayerScaling({ playerScale: "1", motionGain: 1 })).toBe(false);
    expect(isPlayerScaling(null)).toBe(false);
  });
});
