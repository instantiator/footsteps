import { rmSync } from "node:fs";

/** Empties the folder tests/setup.ts records console output in, so a run's summary counts only that run. */
export default function emptyConsoleRecord() {
  rmSync("test-results/unit-console", { recursive: true, force: true });
}
