import { zipSync } from "fflate";

/** Characters a file name can't hold on some systems. */
const UNSAFE = '/\\:*?"<>|';

/**
 * A file name for a code's text: unsafe and control characters become `_`, leading and trailing dots and spaces go,
 * and a name already taken (ignoring case, as some file systems do) gets `-2`, `-3`, ….
 * @param taken the names given so far, lower-cased; the new name is added
 */
export const printableName = (text: string, taken: Set<string>): string => {
  const safe = [...text].map((char) => (char < " " || UNSAFE.includes(char) ? "_" : char)).join("");
  const base = safe.replace(/^[. ]+|[. ]+$/g, "") || "code";
  let name = base;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base}-${n}`;
  taken.add(name.toLowerCase());
  return name;
};

/** The pixels each module of a printed code takes, so it stays sharp when printed large. */
const SCALE = 16;

/** The barcode writer, fetched only when asked, and served with the game rather than a CDN. */
export const loadZxingWriter = async () => {
  const [{ prepareZXingModule, writeBarcode }, { default: wasmUrl }] = await Promise.all([
    import("zxing-wasm/writer"),
    import("zxing-wasm/writer/zxing_writer.wasm?url"),
  ]);
  prepareZXingModule({
    overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasmUrl : prefix + path) },
  });
  return writeBarcode;
};

/** A zip of each code as a QR code and an Aztec code, `<text>.qrcode.png` and `<text>.aztec.png`. */
export const printablesZip = async (codes: string[]): Promise<Blob> => {
  const writeBarcode = await loadZxingWriter();
  const png = async (text: string, format: "QRCode" | "Aztec"): Promise<Uint8Array> => {
    const { image, error } = await writeBarcode(text, { format, scale: SCALE });
    if (!image) throw new Error(`Could not make a ${format} code for "${text}": ${error}`);
    return new Uint8Array(await image.arrayBuffer());
  };
  const taken = new Set<string>();
  const files: Record<string, [Uint8Array, { level: 0 }]> = {};
  for (const code of codes) {
    const name = printableName(code, taken);
    files[`${name}.qrcode.png`] = [await png(code, "QRCode"), { level: 0 }];
    files[`${name}.aztec.png`] = [await png(code, "Aztec"), { level: 0 }];
  }
  return new Blob([zipSync(files)], { type: "application/zip" });
};
