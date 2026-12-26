import { useEffect, useRef, useState } from "react";

/** The zoom levels the viewer steps through, as multiples of the dialog's width. */
const ZOOMS = [1, 1.5, 2, 3, 4];

/**
 * A picture shown large in a dialog, to zoom in and out of, and pan by scrolling. Closes with its button or Esc.
 * @param src the picture to show; nothing shows while it is undefined
 */
export default function ImageViewer({ src, onClose }: { src: string | undefined; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState(0);

  useEffect(() => {
    if (src !== undefined && dialog.current?.open === false) dialog.current.showModal();
  }, [src]);

  if (src === undefined) return null;
  const close = () => {
    setZoom(0);
    onClose();
  };
  return (
    <dialog ref={dialog} className="guide-viewer" aria-label="Picture" onClose={close}>
      <div className="guide-viewer-bar">
        <button type="button" title="Zoom out" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>
          −
        </button>
        <button type="button" title="Zoom in" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>
          +
        </button>
        <button type="button" title="Close" onClick={() => dialog.current?.close()}>
          ✕
        </button>
      </div>
      <div className="guide-viewer-picture">
        <img src={src} alt="" style={{ width: `${ZOOMS[zoom] * 100}%` }} />
      </div>
    </dialog>
  );
}
