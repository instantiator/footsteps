import { useRef, useState, type CSSProperties } from "react";
import type { GameId } from "../../entities/data/GameData";
import { getBaseURL } from "../../util/ObjectUtils";
import { loadZxingWriter } from "../landing/QrPrintables";
import { addressUrl, guidePath } from "./GuideUrls";

/** Where the guide opens, and whether that's on the local network, so another device can open it. */
interface GuideAddress {
  /** The guide's address. */
  url: string;
  /** Whether it's a network address, rather than this machine's. */
  onNetwork: boolean;
}

/** The guide's address on the server's first network address, or on this machine's if the server gives none. */
const guideAddress = async (gameId: GameId): Promise<GuideAddress> => {
  const local = { url: new URL(guidePath(gameId), getBaseURL()).toString(), onNetwork: false };
  try {
    const answer: unknown = await (await fetch(addressUrl())).json();
    const urls = typeof answer === "object" && answer !== null && "urls" in answer ? answer.urls : undefined;
    const network = Array.isArray(urls) && typeof urls[0] === "string" ? urls[0] : undefined;
    return network === undefined ? local : { url: new URL(guidePath(gameId), network).toString(), onNetwork: true };
  } catch {
    // Static hosting, or a server without the relay, has no address to give
    return local;
  }
};

/** A QR code of the text, as an object URL to free when done. The dialog's white background is its quiet zone. */
const qrImage = async (text: string): Promise<string> => {
  const writeBarcode = await loadZxingWriter();
  const { image, error } = await writeBarcode(text, { format: "QRCode", scale: 8, addQuietZones: false });
  if (!image) throw new Error(error);
  return URL.createObjectURL(image);
};

/** The dialog's look, inline so that it also works in the HUD's pop-out window, which has no stylesheets. */
const DIALOG_STYLE: CSSProperties = {
  width: "min(20rem, 90vw)",
  padding: "1rem 1.25rem 1.25rem",
  border: "1px solid #22303c",
  borderRadius: 8,
  background: "#fff",
  color: "#22303c",
  fontFamily: "var(--app-font, sans-serif)",
  fontSize: 15,
  lineHeight: 1.4,
};

/** The dialog's contents, a column with even gaps and no margins of the page's own. */
const COLUMN_STYLE: CSSProperties = { display: "flex", flexDirection: "column", alignItems: "center", gap: "0.75rem" };

/** The heading row: the title, and the close button. */
const TITLE_STYLE: CSSProperties = { display: "flex", alignItems: "center", alignSelf: "stretch", gap: "0.5rem" };

/** The note that the address only works on this machine: one small callout. */
const NOTE_STYLE: CSSProperties = {
  margin: 0,
  padding: "0.5rem 0.75rem",
  borderLeft: "3px solid #b45f06",
  background: "#fdf3e1",
  fontSize: 13,
  textAlign: "left",
  textWrap: "pretty",
};

/** The dialog's QR code of the guide's address, as it's made, and the address as a link. */
function GuideAddressView({ address, qr }: { address: GuideAddress | undefined; qr: string | "failed" | undefined }) {
  return (
    <>
      {qr === undefined && <p style={{ margin: 0 }}>Making the QR code…</p>}
      {qr === "failed" && <p style={{ margin: 0 }}>Could not make the QR code.</p>}
      {qr !== undefined && qr !== "failed" && (
        <img
          src={qr}
          alt="QR code of the game guide's address"
          style={{ width: "10rem", height: "10rem", imageRendering: "pixelated" }}
        />
      )}
      {address && (
        <a
          href={address.url}
          target="_blank"
          rel="noreferrer"
          title="Open in a new tab"
          style={{ fontFamily: "monospace", fontSize: 13, wordBreak: "break-all", textAlign: "center" }}
        >
          {address.url} ↗
        </a>
      )}
      {address && !address.onNetwork && (
        <p style={NOTE_STYLE}>
          This address only works on this machine. To open the guide on another device, start with{" "}
          <code>./start-static.sh</code> (not <code>--private</code>), or <code>npm run dev -- --host</code>.
        </p>
      )}
    </>
  );
}

/**
 * A Guide button: it opens a dialog with a QR code of the game guide's address, to open on another device such as a
 * phone, and a link to open it in a new tab here.
 */
export default function GuideButton({
  gameId,
  className,
  style,
}: {
  gameId: GameId;
  className?: string;
  style?: CSSProperties;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [address, setAddress] = useState<GuideAddress>();
  const [qr, setQr] = useState<string | "failed">();

  const open = () => {
    dialog.current?.showModal();
    guideAddress(gameId)
      .then((found) => {
        setAddress(found);
        return qrImage(found.url);
      })
      .then(setQr)
      .catch(() => setQr("failed"));
  };

  const closed = () => {
    if (qr !== undefined && qr !== "failed") URL.revokeObjectURL(qr);
    setQr(undefined);
    setAddress(undefined);
  };

  return (
    <>
      <button type="button" className={className} style={style} onClick={open}>
        Guide
      </button>
      <dialog ref={dialog} aria-label="Game guide" style={DIALOG_STYLE} onClose={closed}>
        <div style={COLUMN_STYLE}>
          <div style={TITLE_STYLE}>
            <h2 style={{ flex: 1, margin: 0, fontSize: 18 }}>Game guide</h2>
            <button
              type="button"
              aria-label="Close"
              title="Close"
              style={{ border: 0, background: "none", color: "inherit", fontSize: 18, cursor: "pointer" }}
              onClick={() => dialog.current?.close()}
            >
              ✕
            </button>
          </div>
          <GuideAddressView address={address} qr={qr} />
        </div>
      </dialog>
    </>
  );
}
