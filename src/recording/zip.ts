// Puts files together into one ZIP archive, without compressing them (PKWARE, 2026: APPNOTE.TXT,
// sections 4.3 and 4.4; see docs/REFERENCES.md).
//
// NOTE: The archive is a `Blob` which refers to the files, so even hundreds of megabytes never
// have to be in the memory of a phone, nor a second time in the storage of the page.

export interface ZipEntry {
  name: string;
  content: Blob;
}

const TABLE = Uint32Array.from({ length: 256 }, (_, i) => {
  let value = i;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

/** The CRC-32 of the bytes, going on from that of what came before. */
export function crc32(bytes: Uint8Array, before = 0): number {
  let crc = ~before;
  for (let i = 0; i < bytes.length; i++) crc = TABLE[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
}

/** Larger archives would need another format, and phones have no space for them anyway. */
const LARGEST = 0xffffffff;
const VERSION = 20;
/** The names are in UTF-8. */
const FLAGS = 0x0800;
const CHUNK = 1 << 20;

/** `onProgress` gets the share which is done. */
export async function zip(
  entries: readonly ZipEntry[],
  madeAt: Date,
  onProgress: (share: number) => void = () => {},
): Promise<Blob> {
  const total = entries.reduce((sum, { content }) => sum + content.size, 0);
  let done = 0;
  let offset = 0;
  const parts: BlobPart[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  const time = (madeAt.getHours() << 11) | (madeAt.getMinutes() << 5) | (madeAt.getSeconds() >> 1);
  const date = ((madeAt.getFullYear() - 1980) << 9) | ((madeAt.getMonth() + 1) << 5) | madeAt.getDate();

  for (const { name, content } of entries) {
    let crc = 0;
    for (let at = 0; at < content.size; at += CHUNK) {
      const bytes = new Uint8Array(await content.slice(at, at + CHUNK).arrayBuffer());
      crc = crc32(bytes, crc);
      done += bytes.length;
      onProgress(done / total);
    }
    const nameBytes = new TextEncoder().encode(name);
    // What both headers have: from the version to the length of the additional fields.
    const shared = [
      ...[u16(VERSION), u16(FLAGS), u16(0), u16(time), u16(date), u32(crc)],
      ...[u32(content.size), u32(content.size), u16(nameBytes.length), u16(0)],
    ];
    const header = join(u32(0x04034b50), ...shared, nameBytes);
    // No comment, first disk, no attributes.
    directory.push(join(u32(0x02014b50), u16(VERSION), ...shared, u16(0), u16(0), u16(0), u32(0), u32(offset), nameBytes));
    parts.push(header, content);
    offset += header.length + content.size;
  }
  const size = directory.reduce((sum, { length }) => sum + length, 0);
  if (offset + size > LARGEST || entries.length > 0xffff) throw new Error("Too much for one archive.");
  const count = u16(entries.length);
  const end = join(u32(0x06054b50), u16(0), u16(0), count, count, u32(size), u32(offset), u16(0));
  return new Blob([...parts, ...directory, end], { type: "application/zip" });
}

const u16 = (value: number) => Uint8Array.of(value & 255, (value >>> 8) & 255);
const u32 = (value: number) => Uint8Array.of(value & 255, (value >>> 8) & 255, (value >>> 16) & 255, value >>> 24);

function join(...pieces: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(pieces.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const piece of pieces) {
    bytes.set(piece, at);
    at += piece.length;
  }
  return bytes;
}
