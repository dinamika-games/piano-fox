// Small helpers to build the page.

/** Appends a new element, and returns it. */
export function addTo<Tag extends keyof HTMLElementTagNameMap>(
  parent: Element,
  tag: Tag,
  text = "",
  className = "",
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className !== "") element.className = className;
  parent.append(element);
  return element;
}

/** NOTE: Only when it changes, so that the browser does not draw the same again. */
export function setText(element: Element, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
