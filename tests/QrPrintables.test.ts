import { describe, expect, it } from "vitest";
import { printableName } from "../src/components/landing/QrPrintables";

/** The names given to each text in turn. */
const names = (...texts: string[]) => {
  const taken = new Set<string>();
  return texts.map((text) => printableName(text, taken));
};

describe("printableName", () => {
  it("keeps a plain keyword as it is", () => {
    expect(names("sesame", "Door 2")).toEqual(["sesame", "Door 2"]);
  });

  it("replaces characters file names can't hold, and control characters", () => {
    expect(names('a/b\\c:d*e?f"g<h>i|j', "tab\there")).toEqual(["a_b_c_d_e_f_g_h_i_j", "tab_here"]);
  });

  it("drops leading and trailing dots and spaces, and names an empty result code", () => {
    expect(names(" ..hidden. ", "...", "")).toEqual(["hidden", "code", "code-2"]);
  });

  it("numbers names that clash, ignoring case", () => {
    expect(names("a/b", "a:b", "Lamp", "lamp")).toEqual(["a_b", "a_b-2", "Lamp", "lamp-2"]);
  });
});
