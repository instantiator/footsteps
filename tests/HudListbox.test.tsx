import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import HudListbox, { type HudListboxProps } from "../src/components/core/HudListbox";

const option = (value: string) => ({ value, label: value, cells: <span>{value}</span> });
const ITEMS: HudListboxProps["items"] = [option("a"), option("b"), "separator", option("c")];

/** A listbox that keeps what is chosen, reporting each choice. */
const Harness = ({ onChange }: { onChange: (value: string) => void }) => {
  const [value, setValue] = useState<string>();
  return (
    <>
      <HudListbox
        label="Trigger"
        placeholder="Pick..."
        items={ITEMS}
        columns="auto"
        value={value}
        onChange={(chosen) => {
          setValue(chosen);
          onChange(chosen);
        }}
      />
      <p>elsewhere</p>
    </>
  );
};

const button = () => screen.getByRole("button", { name: /^Trigger:/ });
const open = () => {
  const onChange = vi.fn();
  render(<Harness onChange={onChange} />);
  fireEvent.click(button());
  return onChange;
};

describe("HudListbox", () => {
  it("opens and closes from its button, following aria-expanded", () => {
    open();
    expect(button()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("listbox", { name: "Trigger" })).toHaveFocus();
    fireEvent.click(button());
    expect(button()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("shows the placeholder, then the chosen label", () => {
    open();
    expect(button()).toHaveTextContent("Pick...");
    fireEvent.click(screen.getByRole("option", { name: "b" }));
    expect(button()).toHaveTextContent("b");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("moves with the arrow keys, Home and End, past the separator, and chooses with Enter", () => {
    const onChange = open();
    const list = screen.getByRole("listbox");
    const active = () => list.getAttribute("aria-activedescendant");
    fireEvent.keyDown(list, { key: "ArrowDown" });
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(active()).toBe(screen.getByRole("option", { name: "c" }).id);
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(active()).toBe(screen.getByRole("option", { name: "c" }).id);
    fireEvent.keyDown(list, { key: "Home" });
    expect(active()).toBe(screen.getByRole("option", { name: "a" }).id);
    fireEvent.keyDown(list, { key: "End" });
    fireEvent.keyDown(list, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("c");
  });

  it("closes without choosing on Escape", () => {
    const onChange = open();
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("closes on a pointer down outside it, but not inside it", () => {
    open();
    fireEvent.pointerDown(screen.getByRole("option", { name: "a" }));
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByText("elsewhere"));
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("is disabled with nothing to choose", () => {
    render(
      <HudListbox
        label="Trigger"
        placeholder="Pick..."
        items={[]}
        columns="auto"
        value={undefined}
        onChange={vi.fn()}
      />,
    );
    expect(button()).toBeDisabled();
  });
});
