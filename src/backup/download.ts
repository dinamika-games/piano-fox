// Gives a file to whoever sits at the device. Nothing is sent to a server.

export type Saved = "saved" | "shared" | "cancelled";

/** Only Safari has it: the page was opened from the home screen of an iPhone or iPad. */
const isOnAppleHomeScreen = () => (navigator as { standalone?: boolean }).standalone === true;

/**
 * NOTE: From the home screen of an iPhone or iPad, a download was reported to lose its name (https://bugs.webkit.org/show_bug.cgi?id=167341). So there we
 * take the sheet of the system, which has "Save to Files". Not tried, as we have no such device.
 */
export function needsSheet(file: File): boolean {
  return isOnAppleHomeScreen() && navigator.canShare?.({ files: [file] }) === true;
}

/** Within a tap. */
export async function saveFile(file: File): Promise<Saved> {
  if (needsSheet(file)) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // It was refused, so perhaps the usual way works.
    }
  }
  const address = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = address;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  // NOTE: Not at once, as the browser may still ask where to put it.
  window.setTimeout(() => URL.revokeObjectURL(address), 60_000);
  return "saved";
}
