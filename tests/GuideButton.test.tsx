import { fireEvent, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import GuideButton from "../src/components/guide/GuideButton";
import { server } from "./mocks/server";

/** Stands in for zxing's barcode writer: a code is made unless a test says otherwise. */
const writeBarcode = vi.fn<(text: string, options: object) => Promise<{ image?: Blob; error: string }>>(async () => ({
  image: new Blob(["qr"]),
  error: "",
}));
vi.mock("../src/components/landing/QrPrintables", () => ({ loadZxingWriter: async () => writeBarcode }));

beforeEach(() => {
  writeBarcode.mockClear();
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  URL.createObjectURL = () => "blob:qr";
  URL.revokeObjectURL = () => undefined;
});

const openGuide = () => {
  render(<GuideButton gameId="unicornica" />);
  fireEvent.click(screen.getByRole("button", { name: "Guide" }));
};

describe("guide button", () => {
  it("shows a QR code of the guide on the server's network address", async () => {
    server.use(http.get("*/api/address", () => HttpResponse.json({ urls: ["http://192.168.0.17:4173/"] })));
    openGuide();

    expect(await screen.findByRole("img", { name: "QR code of the game guide's address" })).toHaveAttribute(
      "src",
      "blob:qr",
    );
    expect(writeBarcode).toHaveBeenCalledWith("http://192.168.0.17:4173/game/unicornica/guide", expect.anything());
    expect(screen.getByRole("heading", { name: "Game guide" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close" })).toHaveAttribute("title", "Close");
    expect(screen.getByRole("link", { name: /192\.168\.0\.17:4173\/game\/unicornica\/guide/ })).toHaveAttribute(
      "title",
      "Open in a new tab",
    );
    expect(screen.queryByText(/only works on this machine/)).toBeNull();
  });

  it("falls back to this machine's address, and says so, without the relay", async () => {
    server.use(http.get("*/api/address", () => new HttpResponse("<html>Not found</html>", { status: 404 })));
    openGuide();

    expect(await screen.findByText(/only works on this machine/)).toHaveTextContent("npm run dev -- --host");
    expect(screen.getByRole("link", { name: /\/game\/unicornica\/guide/ })).toHaveAttribute(
      "href",
      `${window.location.origin}/game/unicornica/guide`,
    );
  });

  it("says when the QR code can't be made", async () => {
    server.use(http.get("*/api/address", () => HttpResponse.json({ urls: [] })));
    writeBarcode.mockResolvedValueOnce({ error: "too long" });
    openGuide();
    expect(await screen.findByText("Could not make the QR code.")).toBeInTheDocument();
  });
});
