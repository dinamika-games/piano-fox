// Reads the archives of the page without unpacking them (PKWARE, 2026: APPNOTE.TXT, sections 4.3
// and 4.4). Also those which another program packed again, with compression.

import { closeSync, openSync, readSync, statSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { crc32 } from "../../src/recording/zip.ts";

export interface ZipFile {
  name: string;
  /** Throws if the file is damaged. */
  read(): Buffer;
}

const END = 22;
const LONGEST_COMMENT = 0xffff;
/** One recording is a minute or two of sound. More is a mistake, or meant to fill the memory. */
const LARGEST = 1 << 29;

/** What is in the archive. Throws if it is none, or a damaged one. */
export function openZip(path: string): ZipFile[] {
  const size = statSync(path).size;
  const tail = readAt(path, Math.max(0, size - END - LONGEST_COMMENT), Math.min(size, END + LONGEST_COMMENT));
  const end = tail.lastIndexOf("PK\x05\x06", "latin1");
  if (end < 0 || end + END > tail.length) throw new Error("is no complete ZIP archive; copy it again");
  const count = tail.readUInt16LE(end + 10);
  const length = tail.readUInt32LE(end + 12);
  const start = tail.readUInt32LE(end + 16);
  if (start + length > size) throw new Error("is a damaged ZIP archive, or one of a kind which is not known here; copy it again, or unpack it");
  const directory = readAt(path, start, length);
  const files: ZipFile[] = [];
  for (let at = 0, i = 0; i < count; i++) {
    if (at + 46 > directory.length || directory.readUInt32LE(at) !== 0x02014b50) throw new Error("is a damaged ZIP archive; copy it again");
    const method = directory.readUInt16LE(at + 10);
    const crc = directory.readUInt32LE(at + 16);
    const packed = directory.readUInt32LE(at + 20);
    const unpacked = directory.readUInt32LE(at + 24);
    const nameLength = directory.readUInt16LE(at + 28);
    const local = directory.readUInt32LE(at + 42);
    const name = directory.toString("utf8", at + 46, at + 46 + nameLength);
    at += 46 + nameLength + directory.readUInt16LE(at + 30) + directory.readUInt16LE(at + 32);
    if (name.endsWith("/")) continue;
    files.push({ name, read: () => read(path, { method, crc, packed, unpacked, local, size }) });
  }
  return files;
}

type Place = Record<"method" | "crc" | "packed" | "unpacked" | "local" | "size", number>;

function read(path: string, { method, crc, packed, unpacked, local, size }: Place): Buffer {
  if (method !== 0 && method !== 8) throw new Error("is packed in a way which is not known here; unpack the archive");
  if (unpacked > LARGEST || local + 30 > size) throw new Error("is damaged in the archive");
  const header = readAt(path, local, 30);
  const start = local + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
  if (start + packed > size) throw new Error("is damaged in the archive");
  let bytes = readAt(path, start, packed);
  try {
    if (method === 8) bytes = inflateRawSync(bytes, { maxOutputLength: Math.max(1, unpacked) });
  } catch {
    throw new Error("is damaged in the archive");
  }
  if (bytes.length !== unpacked || crc32(bytes) !== crc) throw new Error("is damaged in the archive: its checksum is wrong");
  return bytes;
}

function readAt(path: string, position: number, length: number): Buffer {
  const file = openSync(path, "r");
  try {
    const bytes = Buffer.alloc(length);
    let done = 0;
    while (done < length) {
      const count = readSync(file, bytes, done, length - done, position + done);
      if (count === 0) break;
      done += count;
    }
    return bytes.subarray(0, done);
  } finally {
    closeSync(file);
  }
}
