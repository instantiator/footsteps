import { useEffect, useRef, useState } from "react";

/** The zoom levels the viewer steps through, as multiples of the size that fits the picture on the screen. */
const ZOOMS = [1, 1.5, 2, 3, 4];

/**
 * A picture shown large in a dialog: it opens fitted to the screen, zooms in from there, and pans by scrolling. Closes
 * with its button or Esc.
 * @param src the picture to show; nothing shows while it is undefined
 */
export default function ImageViewer({ src, onClose }: { src: string | undefined; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0);
  const [fitWidth, setFitWidth] = useState<number>();

  useEffect(() => {
    if (src !== undefined && dialog.current?.open === false) dialog.current.showModal();
  }, [src]);

  if (src === undefined) return null;
  const close = () => {
    setZoom(0);
    setFitWidth(undefined);
    onClose();
  };
  const fit = (picture: HTMLImageElement) => {
    const box = area.current;
    if (!box || picture.naturalWidth === 0 || picture.naturalHeight === 0) return;
    const scale = Math.min(box.clientWidth / picture.naturalWidth, box.clientHeight / picture.naturalHeight);
    setFitWidth(picture.naturalWidth * scale);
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
      <div ref={area} className="guide-viewer-picture">
        <img
          src={src}
          alt=""
          onLoad={(event) => fit(event.currentTarget)}
          style={fitWidth === undefined ? undefined : { width: `${fitWidth * ZOOMS[zoom]}px` }}
        />
      </div>
    </dialog>
  );
}
