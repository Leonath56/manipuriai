import test from "node:test";
import assert from "node:assert/strict";
import { decodeVoice, voiceChunk, recording } from "../src/lib/voice-wav.ts";

function sample() {
  const wav = Buffer.alloc(48044);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(24000, 24);
  wav.writeUInt32LE(48000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(48000, 40);
  for (let i = 0; i < 24000; i++) wav.writeInt16LE(Math.round(10000*Math.sin(i*2*Math.PI*220/24000)), 44+i*2);
  return wav;
}

test("single download keeps the original bytes", async () => {
  const original = sample();
  const bytes = decodeVoice(original.toString("base64"));
  assert.deepEqual(Buffer.from(await recording([bytes]).arrayBuffer()), original);
  assert.throws(() => voiceChunk(bytes.slice(0,-2), 1));
  assert.throws(() => recording([]));
});

test("all 16 speed settings preserve pitch and produce correct WAV lengths", async () => {
  const wav = new Uint8Array(sample());
  for (let i = 15; i <= 30; i++) {
    const speed = i / 20;
    const adjusted = voiceChunk(wav, speed);
    const pcm = new Int16Array(adjusted.buffer, 44);
    assert.equal(pcm.length, Math.round(24000 / speed));
    const hz = pcm.filter((x,j) => x > 0 && pcm[j-1] <= 0).length * 24000 / pcm.length;
    assert.ok(Math.abs(hz - 220) < 3);
    const file = new DataView(await recording([adjusted, adjusted]).arrayBuffer());
    assert.equal(file.byteLength, 44 + pcm.length*4 + 5760);
    assert.equal(file.getUint32(40,true), file.byteLength-44);
    assert.equal(file.getUint32(4,true), file.byteLength-8);
  }
});
