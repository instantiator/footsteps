import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { describe, expect, it } from "vitest";
import Tabs from "../src/components/landing/Tabs";
import { hydratePrerendered } from "./helpers/hydrate";

/** Shows the current hash, so tests can see where the tabs put it. */
function Hash() {
  return <output>{useLocation().hash}</output>;
}

const TABS = [
  { id: "one", label: "One", content: <p>First</p> },
  { id: "two", label: "Two", content: <p>Second</p> },
  { id: "three", label: "Three", content: <p>Third</p> },
];

const renderTabs = (url = "/", options: { useHash?: boolean; keepMounted?: boolean } = {}) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Tabs {...options} tabs={TABS} />
      <Hash />
    </MemoryRouter>,
  );

const tab = (name: string) => screen.getByRole("tab", { name });

describe("Tabs", () => {
  it("opens on the first tab, with only it in the Tab order", () => {
    renderTabs();
    expect(tab("One")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("First");
    expect(screen.getByRole("tabpanel")).toHaveAccessibleName("One");
    expect(screen.getAllByRole("tab").map((button) => button.tabIndex)).toEqual([0, -1, -1]);
  });

  it("opens on the tab the hash names, and on the first for a hash it doesn't know", () => {
    const { unmount } = renderTabs("/#three");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Third");
    unmount();
    renderTabs("/#nowhere");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("First");
  });

  it("chooses a tab on a click, and puts it in the hash", () => {
    renderTabs();
    fireEvent.click(tab("Two"));
    expect(tab("Two")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Second");
    expect(screen.getByRole("status")).toHaveTextContent("#two");
  });

  it("moves the choice and the focus with the arrow keys, Home and End, wrapping round", () => {
    renderTabs();
    fireEvent.keyDown(tab("One"), { key: "ArrowLeft" });
    expect(tab("Three")).toHaveFocus();
    expect(tab("Three")).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(tab("Three"), { key: "ArrowRight" });
    expect(tab("One")).toHaveFocus();
    fireEvent.keyDown(tab("One"), { key: "End" });
    expect(tab("Three")).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(tab("Three"), { key: "Home" });
    expect(tab("One")).toHaveAttribute("aria-selected", "true");
  });

  it("hydrates a prerendered page, which has no hash, without a mismatch, then opens the hash's tab", async () => {
    const tabsAt = (url: string) => (
      <MemoryRouter initialEntries={[url]}>
        <Tabs tabs={TABS} />
      </MemoryRouter>
    );
    const { recovered } = await hydratePrerendered(tabsAt("/"), tabsAt("/#three"));

    expect(recovered).toEqual([]);
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Third");
  });

  it("keeps the choice out of the hash without useHash, and ignores the hash it's opened with", () => {
    renderTabs("/#three", { useHash: false });
    expect(screen.getByRole("tabpanel")).toHaveTextContent("First");
    fireEvent.click(tab("Two"));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Second");
    expect(screen.getByRole("status")).toHaveTextContent("#three");
  });

  it("keeps every panel rendered with keepMounted, showing only the chosen one", () => {
    renderTabs("/", { keepMounted: true });
    expect(screen.getByText("Third")).not.toBeVisible();
    expect(screen.getByRole("tabpanel")).toHaveTextContent("First");
    fireEvent.click(tab("Three"));
    expect(screen.getByText("First")).not.toBeVisible();
    expect(screen.getByRole("tabpanel")).toHaveAccessibleName("Three");
  });
});
