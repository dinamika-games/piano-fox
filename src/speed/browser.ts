// Which browser and device this is, for the result which the user copies.

// NOTE: TypeScript does not know it, as only Chrome and its relatives have it:
// https://developer.mozilla.org/en-US/docs/Web/API/NavigatorUAData
interface UserAgentData {
  getHighEntropyValues(hints: string[]): Promise<{
    model?: string;
    platform?: string;
    platformVersion?: string;
    fullVersionList?: { brand: string; version: string }[];
  }>;
}

/**
 * NOTE: Chrome on Android calls every device "Android 10; K" in the user agent,
 * so we ask for the model. It stays on the page, unless the user sends it.
 */
export async function describeBrowser(navigator: Navigator): Promise<string> {
  const data = (navigator as { userAgentData?: UserAgentData }).userAgentData;
  if (data === undefined) return navigator.userAgent;
  try {
    const { model, platform, platformVersion, fullVersionList } = await data.getHighEntropyValues([
      "model",
      "platform",
      "platformVersion",
      "fullVersionList",
    ]);
    const brands = (fullVersionList ?? [])
      .filter(({ brand }) => !/not.*brand/i.test(brand))
      .map(({ brand, version }) => `${brand} ${version}`);
    const parts = [brands.join(", "), `${platform ?? ""} ${platformVersion ?? ""}`.trim(), model ?? ""];
    return parts.filter((part) => part !== "").join("; ") || navigator.userAgent;
  } catch {
    return navigator.userAgent;
  }
}
