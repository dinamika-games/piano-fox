// The finished recordings on this device, as the page shows, saves and deletes them.

import { FOLDER, labelName, openFolder, soundName } from "./files.ts";
import { folderOf, type Label, readLabel } from "./label.ts";
import { zip } from "./zip.ts";

/** All labels, the oldest first. */
export async function loadLabels(): Promise<Label[]> {
  const folder = await openFolder();
  const labels: Label[] = [];
  for await (const handle of folder.values()) {
    if (handle.kind !== "file" || !handle.name.endsWith(".json")) continue;
    const label = readLabel(await (await handle.getFile()).text());
    if (label !== null) labels.push(label);
  }
  return labels.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Undefined if the page was closed before there was any sound. */
export async function soundOf(id: string): Promise<File | undefined> {
  try {
    return await (await (await openFolder()).getFileHandle(soundName(id))).getFile();
  } catch {
    return undefined;
  }
}

export async function removeRecording(id: string): Promise<void> {
  const folder = await openFolder();
  // The sound first: a label without a sound is still shown, and can be deleted again.
  for (const name of [soundName(id), labelName(id)]) {
    try {
      await folder.removeEntry(name);
    } catch (error) {
      if ((error as DOMException).name !== "NotFoundError") throw error;
    }
  }
}

/** Also what this version of the page cannot read. */
export async function removeAll(): Promise<void> {
  await openFolder();
  await (await navigator.storage.getDirectory()).removeEntry(FOLDER, { recursive: true });
}

/** In bytes. */
export async function sizeOfAll(labels: readonly Label[]): Promise<number> {
  const sounds = await Promise.all(labels.map(({ id }) => soundOf(id)));
  return sounds.reduce((sum, sound) => sum + (sound?.size ?? 0), 0);
}

/** One archive with all recordings, in a folder called `name`; those with voices apart. */
export async function archive(
  labels: readonly Label[],
  name: string,
  readme: string,
  onProgress: (share: number) => void,
): Promise<Blob> {
  const folder = await openFolder();
  const entries = [{ name: `${name}/README.txt`, content: new Blob([readme]) }];
  for (const label of labels) {
    const path = `${name}/${folderOf(label)}/`;
    const sound = await soundOf(label.id);
    if (sound !== undefined) entries.push({ name: path + soundName(label.id), content: sound });
    const file = await (await folder.getFileHandle(labelName(label.id))).getFile();
    entries.push({ name: path + labelName(label.id), content: file });
  }
  return zip(entries, new Date(), onProgress);
}
