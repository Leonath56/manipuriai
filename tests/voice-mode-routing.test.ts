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
  assert.match(input, /if \(voiceMode\) return await transcribeVoice\(/);
  const chat = source("routes/api/chat.ts");
  assert.doesNotMatch(chat, /fetchLegacyChatCompletion|gemini-3\.7-flash/);
  assert.match(chat, /const imageRequest = textChat &&/);
  assert.match(chat, /const complete = fetchChatCompletion;/);
});

test("Voice Mode stops before the shared TTS gateway", () => {
  const speech = source("lib/tts.functions.ts");
  const guard = speech.indexOf("if (data.voiceMode) return");
  assert.ok(guard > 0 && guard < speech.indexOf("process.env.LOVABLE_API_KEY"));
});

import { transcribeVoice } from "../src/lib/voice-transcription.server.ts";

test("native Gemini transcription sends real audio bytes, reads text and never retries through the gateway", async () => {
  const original = globalThis.fetch;
  const key = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-only";
  const signal = new AbortController().signal;
  let calls = 0;
  try {
    for (const mime of ["audio/wav", "audio/mp4", "audio/webm"]) {
      const clip = new File([new Uint8Array([1,2,3])], "clip", { type: mime });
      for (const status of [200,400,404,429]) {
        globalThis.fetch = async (url, init) => {
          calls++;
          assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent");
          assert.equal(new Headers(init?.headers).get("x-goog-api-key"), "test-only");
          const body = JSON.parse(String(init?.body));
          assert.deepEqual(body.contents[0].parts, [{text:"Transcribe"}, {inlineData:{mimeType:mime,data:"AQID"}}]);
          return status === 200
            ? Response.json({ candidates:[{content:{parts:[{thought:true,text:"skip"},{text:"Hello"}]}}] })
            : new Response("private details", {status});
        };
        const response = await transcribeVoice(clip, "Transcribe", signal);
        if (status === 200) assert.deepEqual(await response.json(), {text:"Hello"});
        else {
          assert.equal(response.ok, false);
          assert.doesNotMatch(await response.text(), /private details/);
        }
      }
    }
    assert.equal(calls, 12);
  } finally {
    globalThis.fetch = original;
    if (key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = key;
  }
});
