import { test } from "node:test";
import assert from "node:assert/strict";
import { getBhashiniConfig, isNativeVoiceWav, transcribeNative, synthesizeNative } from "../src/lib/bhashini.server.ts";

const config = getBhashiniConfig({ BHASHINI_VOICE_ENABLED: "true", BHASHINI_INFERENCE_API_KEY: "test-key" })!;
function wav() {
  const b = Buffer.alloc(44 + 32000);
  b.write("RIFF"); b.writeUInt32LE(b.length - 8, 4); b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(b.length - 44, 40);
  return b;
}
const response = (row: object) => Response.json({ pipelineResponse: [row] });
test("feature is opt-in and requires an inference key", () => {
  assert.equal(getBhashiniConfig({ BHASHINI_INFERENCE_API_KEY: "x" }), null);
  assert.equal(getBhashiniConfig({ BHASHINI_VOICE_ENABLED: "true" }), null);
  assert.equal(config.asrService, "bhashini/ai4bharat/conformer-multilingual-asr");
  assert.equal(config.ttsService, "ai4bharat/indic-tts-coqui-misc-gpu--t4");
});
test("validates 16k mono PCM WAV", () => {
  assert.equal(isNativeVoiceWav(wav()), true);
  const b = wav(); b.writeUInt32LE(44100, 24);
  assert.equal(isNativeVoiceWav(b), false);
  assert.equal(isNativeVoiceWav(Buffer.from("not WAV")), false);
});
test("ASR sends documented task, auth, language and base64 audio", async () => {
  const mock: typeof fetch = async (url, init) => {
    assert.equal(url, "https://dhruva-api.bhashini.gov.in/services/inference/pipeline");
    assert.equal(new Headers(init?.headers).get("authorization"), "test-key");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.pipelineTasks[0].taskType, "asr");
    assert.equal(body.pipelineTasks[0].config.language.sourceLanguage, "mni");
    assert.equal(body.pipelineTasks[0].config.samplingRate, 16000);
    assert.equal(body.inputData.audio[0].audioContent, wav().toString("base64"));
    return response({ taskType: "asr", output: [{ source: " ꯃꯅꯤꯄꯨꯔ " }] });
  };
  assert.equal(await transcribeNative(config, wav(), mock), "ꯃꯅꯤꯄꯨꯔ");
});
test("ASR silence does not cause a second paid request", async () => {
  assert.equal(await transcribeNative(config, wav(), async () => response({ taskType: "asr", output: [{ source: "" }] })), "");
});
test("ASR rejects incompatible script, malformed response and upstream failure", async () => {
  await assert.rejects(transcribeNative(config, wav(), async () => response({ taskType: "asr", output: [{ source: "Latin" }] })));
  await assert.rejects(transcribeNative(config, wav(), async () => Response.json({})));
  await assert.rejects(transcribeNative(config, wav(), async () => new Response(null, { status: 429 })));
});
test("TTS sends gender and Manipuri service and validates WAV", async () => {
  const audio = wav().toString("base64");
  const result = await synthesizeNative(config, "ꯃꯅꯤꯄꯨꯔ", "male", async (_, init) => {
    const body = JSON.parse(String(init?.body));
    assert.equal(body.pipelineTasks[0].taskType, "tts");
    assert.equal(body.pipelineTasks[0].config.gender, "male");
    assert.equal(body.pipelineTasks[0].config.serviceId, config.ttsService);
    assert.equal(body.inputData.input[0].source, "ꯃꯅꯤꯄꯨꯔ");
    return response({ taskType: "tts", audio: [{ audioContent: audio }] });
  });
  assert.deepEqual(result, { audio, mime: "audio/wav" });
});
test("TTS rejects invalid audio and non-Mayek input", async () => {
  await assert.rejects(synthesizeNative(config, "ꯃꯅꯤꯄꯨꯔ", "female", async () => response({ taskType: "tts", audio: [{ audioContent: "bad" }] })));
  await assert.rejects(synthesizeNative(config, "English", "female", async () => { throw new Error("Must not call"); }));
});
