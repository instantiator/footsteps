import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router";
import SceneRenderer from "../src/pages/SceneRenderer";

const json = () => screen.getByLabelText("Weather JSON").textContent;

describe("the scene renderer's weather picker", () => {
  it("shows no weather until a kind is ticked, then mounts the weather layer for it", async () => {
    const { container } = render(
      <MemoryRouter>
        <SceneRenderer />
      </MemoryRouter>,
    );
    expect(json()).toBe("[]");
    expect(container.querySelectorAll("canvas.weatherLayer")).toHaveLength(0);
    fireEvent.click(screen.getByRole("checkbox", { name: "rain" }));
    await waitFor(() => expect(container.querySelectorAll("canvas.weatherLayer").length).toBeGreaterThan(0));
  });

  it("shows the picks as JSON for a scene's weather, leaving out default extents", () => {
    render(
      <MemoryRouter>
        <SceneRenderer />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "rain" }));
    fireEvent.change(screen.getByLabelText("rain intensity"), { target: { value: "0.6" } });
    expect(json()).toBe('[{"type":"rain","intensity":0.6}]');

    fireEvent.change(screen.getAllByRole("combobox", { name: /left/ })[0], { target: { value: "left-wall" } });
    fireEvent.change(screen.getAllByRole("combobox", { name: /rear/ })[0], { target: { value: "number" } });
    fireEvent.change(screen.getByLabelText("rear extent"), { target: { value: "30" } });
    expect(json()).toBe('[{"type":"rain","intensity":0.6,"extent":{"left":"left-wall","rear":30}}]');
  });
});
