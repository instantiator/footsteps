import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";

const DIR = "public/games/rules-demo/videos";
const MAX_BYTES = 2 * 1024 * 1024;
const CLIPS = ["screen.mp4", "cutscene.mp4", "npc.webm", "npc.mov", "npc.webp"];

const hasFfprobe = (() => {
  try {
    execFileSync("ffprobe", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

describe("rules-demo test clips", () => {
  it.each(CLIPS)("%s exists and is small enough to commit", (clip) => {
    const path = `${DIR}/${clip}`;
    expect(existsSync(path)).toBe(true);
    expect(statSync(path).size).toBeLessThanOrEqual(MAX_BYTES);
  });

  // The NPC clip is only useful if its background really is transparent.
  it.skipIf(!hasFfprobe)("npc.webm declares an alpha channel", () => {
    const tags = execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream_tags=alpha_mode",
        "-of",
        "csv=p=0",
        `${DIR}/npc.webm`,
      ],
      { encoding: "utf8" },
    );
    expect(tags.trim()).toBe("1");
  });
});
