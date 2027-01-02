import test from "node:test";
import assert from "node:assert/strict";
import {
  beginStream, clearIfCurrent, getActiveStream, setActiveStream,
} from "../src/lib/active-stream.ts";
import { clearLocalUserData, getDraftEpoch } from "../src/lib/chat-cache.ts";

function start(chatId: string) {
  return beginStream({
    chatId, timestamp: 1, userText: "Hello", userImages: [],
    streaming: "", generatingImage: false, done: false, baseCount: 0,
  });
}

test("late chunks, metadata and errors cannot change a newer chat", () => {
  const first = start("one");
  const second = start("two");
  second.append("second");
  first.append("stale");
  first.update({ done: true, chatId: "one" });
  first.clear();
  assert.equal(getActiveStream()?.chatId, "two");
  assert.equal(getActiveStream()?.streaming, "second");
  assert.equal(getActiveStream()?.done, false);
  assert.equal(first.current(), false);
  second.clear();
});

test("a delayed cleanup cannot clear the next turn in the same chat", () => {
  const first = start("one");
  first.update({ done: true });
  const snapshot = getActiveStream()!;
  const second = start("one");
  clearIfCurrent(snapshot);
  assert.equal(second.current(), true);
  clearIfCurrent(getActiveStream()!);
  assert.equal(getActiveStream(), null);
});

test("sign-out invalidates pending saves and stream callbacks", () => {
  const epoch = getDraftEpoch();
  const first = start("pending");
  clearLocalUserData();
  setActiveStream(null);
  assert.notEqual(getDraftEpoch(), epoch);
  first.append("late");
  assert.equal(first.current(), false);
  assert.equal(getActiveStream(), null);
});
