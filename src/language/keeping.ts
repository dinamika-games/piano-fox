// Which language was chosen: for the device, not for the child, as somebody has to be able to read the way to it. Knows no browser.

import type { DeviceStorage } from "../hearing/pianostore.ts";
import type { Language } from "./languages.ts";

export const LANGUAGE_STORAGE_KEY = "piano-fox-language";
/** In the address: for whoever translates or tests. It holds only for this address, and is not kept. */
export const ADDRESS_KEY = "language";

export const keepLanguage = (storage: DeviceStorage, { code }: Language): void => storage.setItem(LANGUAGE_STORAGE_KEY, code);

/**
 * `undefined`: it has to be asked. NOTE: While there is only one, nobody is asked, and nothing is kept: whoever played before is asked once, as soon as
 * there are others.
 */
export function languageToOpen(offered: readonly Language[], storage: DeviceStorage, address = ""): Language | undefined {
  const find = (code: string | null) => offered.find((one) => one.code === code);
  return find(new URLSearchParams(address).get(ADDRESS_KEY)) ?? find(storage.getItem(LANGUAGE_STORAGE_KEY)) ?? (offered.length === 1 ? offered[0] : undefined);
}

/** The same address without the language in it, or that would win over what was chosen. */
export function addressWithout(href: string): string {
  const address = new URL(href);
  address.searchParams.delete(ADDRESS_KEY);
  return address.href;
}
