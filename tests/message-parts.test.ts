import { describe, expect, it } from "vitest";
import { splitMessageParts } from "../src/lib/message-parts";

describe("splitMessageParts", () => {
  it("returns an attached image and the text sent with it", () => {
    const url = "data:image/png;base64,iVBORw0KGgo=";
    expect(splitMessageParts(`![image](${url})\nWhat is this?`)).toEqual([
      { type: "image", url },
      { type: "text", text: "What is this?" },
    ]);
  });

  it("returns every image of a message with several attachments", () => {
    const a = "data:image/jpeg;base64,AAAA";
    const b = "data:image/jpeg;base64,BBBB";
    const parts = splitMessageParts(`![image](${a})\n![image](${b})`);
    expect(parts).toEqual([{ type: "image", url: a }, { type: "image", url: b }]);
  });

  it("keeps a plain message as text", () => {
    expect(splitMessageParts("Hello there")).toEqual([{ type: "text", text: "Hello there" }]);
  });

  it("never turns a script link into an image", () => {
    const parts = splitMessageParts("![x](javascript:alert(1)) hi");
    expect(parts.some((p) => p.type === "image")).toBe(false);
  });
});
