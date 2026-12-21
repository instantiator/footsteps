import { expect, test } from "./fixtures/test";

test("records console messages and uncaught errors from the page", async ({ page, consoleLog, expectConsole }) => {
  expectConsole(/^probe warning$/, /^probe error$/);
  await page.setContent(`<script>
    console.warn("probe warning");
    setTimeout(() => { throw new Error("probe error"); });
  </script>`);

  await expect
    .poll(() => consoleLog.map(({ type, text }) => ({ type, text })))
    .toEqual(
      expect.arrayContaining([
        { type: "warning", text: "probe warning" },
        { type: "pageerror", text: "probe error" },
      ]),
    );
  expect(consoleLog.every((entry) => entry.spec === "console-capture.spec.ts")).toBe(true);
});

test("fails a test whose declared console message never appears", async ({ page, expectConsole }) => {
  test.fail();
  expectConsole(/a message nothing prints/);
  await page.setContent("<p>quiet</p>");
});

test("fails a test whose page prints a warning it didn't declare", async ({ page, consoleLog }) => {
  test.fail();
  await page.setContent(`<script>console.warn("undeclared warning")</script>`);
  await expect.poll(() => consoleLog.length).toBe(1);
});
