import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (file: string) => readFileSync(new URL("../src/" + file, import.meta.url), "utf8");

// The endpoints are shared with dictation, images, and Read Aloud. Check
// that Voice Mode consistently selects its own billing path at each boundary.
test("Voice Mode marks all three requests", () => {
  const page = source("routes/_authenticated/voice.tsx");
  assert.match(page, /fd\.append\("source", "voice"\)/);
  assert.match(page, /source: "voice"/);
  assert.match(page, /voiceMode: true/);
});

test("voice transcription and chat bypass the legacy gateway", () => {
  const input = source("routes/api/transcribe.ts");
  assert.match(input, /const voiceMode = form\.get\("source"\) === "voice"/);
  assert.match(input, /const useGemini = voiceMode \|\|/);
  assert.match(input, /if \(voiceMode\) \{\s*res = await fetchChatCompletion\(/);
  const chat = source("routes/api/chat.ts");
  assert.doesNotMatch(chat, /fetchLegacyChatCompletion/);
  assert.match(chat, /const imageRequest = textChat &&/);
  assert.match(chat, /const complete = fetchChatCompletion;/);
});

test("Voice Mode stops before the shared TTS gateway", () => {
  const speech = source("lib/tts.functions.ts");
  const guard = speech.indexOf("if (data.voiceMode) return");
  assert.ok(guard > 0 && guard < speech.indexOf("process.env.LOVABLE_API_KEY"));
});
