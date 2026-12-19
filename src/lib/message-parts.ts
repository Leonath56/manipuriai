// Splits a stored chat message into its text and the images embedded in it.
// Attached and generated images are saved inline as markdown: ![alt](url).
export type MessagePart = { type: "image"; url: string } | { type: "text"; text: string };

const IMAGE_MARKDOWN = /!\[[^\]]*\]\(([^)\s]+)\)/g;

// Only inline image data and secure links are shown; anything else stays text.
function isDisplayableImageUrl(url: string): boolean {
  return /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(url) || /^https:\/\//i.test(url);
}

export function splitMessageParts(content: string): MessagePart[] {
  const parts: MessagePart[] = [];
  const pushText = (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    const prev = parts[parts.length - 1];
    if (prev && prev.type === "text") prev.text = `${prev.text}\n${text}`;
    else parts.push({ type: "text", text });
  };
  let last = 0;
  for (const match of content.matchAll(IMAGE_MARKDOWN)) {
    const url = match[1] ?? "";
    const index = match.index ?? 0;
    pushText(content.slice(last, index));
    if (isDisplayableImageUrl(url)) parts.push({ type: "image", url });
    else pushText("[image]");
    last = index + match[0].length;
  }
  pushText(content.slice(last));
  return parts;
}
