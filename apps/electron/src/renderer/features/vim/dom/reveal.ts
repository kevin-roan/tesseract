import { isMultiline, type VimField } from "./field";

const COPIED_STYLES = [
  "font",
  "letterSpacing",
  "wordSpacing",
  "textIndent",
  "textTransform",
  "tabSize",
  "overflowWrap",
  "wordBreak",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
] as const;

/** Where the caret sits in the field's content, measured on a hidden copy because browsers do not expose it. */
function caretBox(field: VimField, at: number): { top: number; left: number; height: number } {
  const style = getComputedStyle(field);
  const mirror = document.createElement("div");
  for (const name of COPIED_STYLES) mirror.style[name] = style[name];
  Object.assign(mirror.style, {
    position: "absolute",
    visibility: "hidden",
    boxSizing: "border-box",
    width: isMultiline(field) ? `${field.clientWidth}px` : "max-content",
    whiteSpace: isMultiline(field) ? "pre-wrap" : "pre",
  });
  const marker = document.createElement("span");
  marker.textContent = field.value[at] === "\n" ? "." : (field.value[at] ?? ".");
  mirror.append(field.value.slice(0, at), marker);
  document.body.append(mirror);
  const box = { top: marker.offsetTop, left: marker.offsetLeft, height: marker.offsetHeight };
  mirror.remove();
  return box;
}

/** Scrolls the field to its caret, which `setSelectionRange` does not do. */
export function revealCaret(field: VimField, at: number): void {
  if (field.scrollHeight <= field.clientHeight && field.scrollWidth <= field.clientWidth) return;
  const { top, left, height } = caretBox(field, at);
  if (!isMultiline(field)) {
    if (left < field.scrollLeft) field.scrollLeft = left;
    else if (left + height > field.scrollLeft + field.clientWidth) field.scrollLeft = left + height - field.clientWidth;
  } else if (top < field.scrollTop) field.scrollTop = top;
  else if (top + height > field.scrollTop + field.clientHeight) field.scrollTop = top + height - field.clientHeight;
}
