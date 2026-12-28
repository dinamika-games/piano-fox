// Where the recordings lie: in the private files of this page, in the browser of this device
// (https://fs.spec.whatwg.org/#origin-private-file-system). They survive closing the page, and
// the sound never has to be in the memory as a whole.

export const FOLDER = "recordings";
export const soundName = (id: string) => `${id}.wav`;
export const labelName = (id: string) => `${id}.json`;

/** Also in the worker. */
export async function openFolder(): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(FOLDER, { create: true });
}
