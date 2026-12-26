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

/** A QR code of the text, as an object URL to free when done. */
const qrImage = async (text: string): Promise<string> => {
  const writeBarcode = await loadZxingWriter();
  const { image, error } = await writeBarcode(text, { format: "QRCode", scale: 8 });
  if (!image) throw new Error(error);
  return URL.createObjectURL(image);
};

/** The dialog's look, inline so that it also works in the HUD's pop-out window, which has no stylesheets. */
const DIALOG_STYLE: CSSProperties = {
  maxWidth: "22rem",
  padding: "1rem",
  border: "1px solid #22303c",
  borderRadius: 8,
  background: "#fff",
  color: "#22303c",
  fontFamily: "var(--app-font, sans-serif)",
  fontSize: 16,
  textAlign: "center",
};

/** The dialog's QR code of the guide's address, as it's made, and the address as a link. */
function GuideAddressView({ address, qr }: { address: GuideAddress | undefined; qr: string | "failed" | undefined }) {
  return (
    <>
      <p style={{ marginTop: 0 }}>Scan to open the game guide on another device:</p>
      {qr === undefined && <p>Making the QR code…</p>}
      {qr === "failed" && <p>Could not make the QR code.</p>}
      {qr !== undefined && qr !== "failed" && (
        <img
          src={qr}
          alt="QR code of the game guide's address"
          style={{ width: "100%", imageRendering: "pixelated" }}
        />
      )}
      {address && (
        <p style={{ wordBreak: "break-all" }}>
          <a href={address.url} target="_blank" rel="noreferrer">
            Open in a new tab
          </a>
          <br />
          <small>{address.url}</small>
        </p>
      )}
      {address && !address.onNetwork && (
        <p>
          <small>
            This address only works on this machine. Start with start-static.sh (not --private) to open the guide on
            another device.
          </small>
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
        <GuideAddressView address={address} qr={qr} />
        <button type="button" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </dialog>
    </>
  );
}
