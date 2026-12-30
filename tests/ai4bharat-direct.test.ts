import { test } from "node:test";
import assert from "node:assert/strict";
import { getDirectSpeechConfig, transcribeDirect, synthesizeDirect } from "../src/lib/ai4bharat-direct.server.ts";

const env = {
  AI4BHARAT_VOICE_ENABLED: "true", AI4BHARAT_VOICE_TOKEN: "a".repeat(40),
  AI4BHARAT_ASR_URL: "https://speech.example/asr", AI4BHARAT_TTS_URL: "https://speech.example/tts",
};
const cfg = getDirectSpeechConfig(env)!;
function wav() {
  const b = Buffer.alloc(44 + 32000);
  b.write("RIFF"); b.writeUInt32LE(b.length - 8, 4); b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(b.length - 44, 40); return b;
}
test("config requires explicit enable, token and secure endpoints", () => {
  assert.ok(cfg);
  assert.equal(getDirectSpeechConfig({ ...env, AI4BHARAT_VOICE_ENABLED: "false" }), null);
  assert.equal(getDirectSpeechConfig({ ...env, AI4BHARAT_VOICE_TOKEN: "short" }), null);
  assert.equal(getDirectSpeechConfig({ ...env, AI4BHARAT_ASR_URL: "http://speech.example/asr" }), null);
  assert.equal(getDirectSpeechConfig({ ...env, AI4BHARAT_TTS_URL: "https://user:password@speech.example/tts" }), null);
  assert.ok(getDirectSpeechConfig({ ...env, AI4BHARAT_ASR_URL: "http://127.0.0.1:8765/asr" }));
});
test("ASR uses direct endpoint and validates script", async () => {
  assert.equal(await transcribeDirect(cfg, wav(), async (url, init) => {
    assert.equal(url, cfg.asrUrl);
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer " + cfg.token);
    assert.equal(init?.redirect, "error");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.language, "mni");
    assert.equal(body.audio, wav().toString("base64"));
    return Response.json({ text: " ꯃꯅꯤꯄꯨꯔ " });
  }), "ꯃꯅꯤꯄꯨꯔ");
  await assert.rejects(transcribeDirect(cfg, wav(), async () => Response.json({ text: "other script" })));
  assert.equal(await transcribeDirect(cfg, wav(), async () => Response.json({ text: "" })), "");
});
test("TTS uses direct host and rejects invalid data", async () => {
  const result = await synthesizeDirect(cfg, "ꯃꯅꯤꯄꯨꯔ", "female", async (url, init) => {
    assert.equal(url, cfg.ttsUrl);
    assert.deepEqual(JSON.parse(String(init?.body)), { language: "mni", text: "ꯃꯅꯤꯄꯨꯔ", gender: "female" });
    return new Response(new Uint8Array(wav()), { headers: { "Content-Type": "audio/wav" } });
  });
  assert.equal(result.audio, wav().toString("base64"));
  await assert.rejects(synthesizeDirect(cfg, "ꯃꯅꯤꯄꯨꯔ", "male", async () => Response.json({ error: "no" })));
  await assert.rejects(transcribeDirect(cfg, wav(), async () => new Response(null, { status: 429 })));
});
