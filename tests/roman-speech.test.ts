import test from "node:test";
import assert from "node:assert/strict";
import { romanSpeech } from "../src/lib/roman-speech.ts";

test("leave English and uncertain replies to the existing reader", () => {
  for (const reply of [
    "Warm water, honey and ginger tea. See a doctor for throat pain.",
    "Voice rest", "Computer", "Imphal is the capital of Manipur.",
    "Khurumjari means hello in Meiteilon.", "They say 'Nahak karamna leiribano?' in Manipuri.",
    "The words eina and eigi are different.", "See https://example.com/eina/yamna",
    "English reply.\n```\neina yamna\n```", "Agenda, pasta, delta."
  ]) assert.equal(romanSpeech(reply), null, reply);
});

test("render only the speech copy of Romanized replies", () => {
  assert.equal(romanSpeech("Nahak karamna leiribano?"), "ꯅꯍꯥꯛ ꯀꯔꯝꯅꯥ ꯂꯩꯔꯤꯕꯅꯣ?");
  assert.equal(romanSpeech("Khurumjari!"), "ꯈꯨꯔꯨꯝꯖꯔꯤ!");
  for (const reply of [
    "Manipur gi capital kadaida?", "Doctor da utkadaba matam:",
    "Thum eshing ashabana gargle touba. Masina throat pain amadi swelling nemthahanbada yamna mateng oi.",
    "Warm water, honey amadi ginger tea gumba asha-aha pot yamna thak-u.",
  ]) {
    const spoken = romanSpeech(reply);
    assert.ok(spoken, reply);
    assert.doesNotMatch(spoken, /[a-z]|undefined/i);
    assert.match(spoken, /[ꯀ-ꯚ]/u);
  }
  assert.match(romanSpeech("Doctor da utkadaba matam:")!, /^ꯗꯣꯛꯇꯔ /);
});
