import test from "node:test";
import assert from "node:assert/strict";
import { resolveReplyLanguage, resolveTextReplyLanguage, textLanguageContract, type ReplyLanguage } from "../src/lib/reply-language.ts";

const cases: [string, ReplyLanguage][] = [
  ["Tell me about Imphal", "en"],
  ["What is Meiteilon?", "en"],
  ["Explain Meiteilon grammar in English", "en"],
  ["What does eigi mean?", "en"],
  ["What does ꯈꯨꯔꯨꯝꯖꯔꯤ mean?", "en"],
  ["Translate 'Khurumjari' to English.", "en"],
  ["Translate ꯈꯨꯔꯨꯝꯖꯔꯤ into English", "en"],
  ["Write a short greeting in Meitei Mayek", "mni-mtei"],
  ["Reply in Manipuri in Meitei Mayek", "mni-mtei"],
  ["Explain photosynthesis in Romanized Manipuri", "mni"],
  ["Translate from English into Meiteilon: hello", "mni"],
  ["In English please", "en"],
  ["In Meitei Mayek please", "mni-mtei"],
  ["In English", "en"],
  ["Manipur gi capital kadaida?", "mni"],
  ["Nang nungairibra?", "mni"],
  ["Phone asi karamna use touba?", "mni"],
  ["ꯈꯨꯔꯨꯝꯖꯔꯤ", "mni-mtei"],
  ["What is the capital of Manipur?", "en"],
  ["photosynthesis", "mni"],
  ['Explain the phrase "reply in English" in Meiteilon', "mni"],
  ["Explain this code: `reply in Meitei Mayek`", "en"],
  ["Translate 'A rainbow is an arc.' into Manipuri", "mni"],
  ["Tell me the meaning of the word time", "en"],
];
for (const [message, expected] of cases) {
  test(`auto text language: ${message}`, () => assert.equal(resolveTextReplyLanguage("auto", message), expected));
}

test("explicit user selector wins", () => {
  assert.equal(resolveTextReplyLanguage("mni-mtei", "Reply in English"), "mni-mtei");
  assert.equal(resolveTextReplyLanguage("en", "Nang nungairibra?"), "en");
  assert.equal(resolveTextReplyLanguage("mni", "What is Meitei Mayek?"), "mni");
});
test("short follow-ups inherit the last substantive user turn", () => {
  assert.equal(resolveTextReplyLanguage("auto", "next", ["What is torque?", "okay"]), "en");
  assert.equal(resolveTextReplyLanguage("auto", "continue", ["Manipur gi capital kadaida?", "ok"]), "mni");
  assert.equal(resolveTextReplyLanguage("auto", "next", ["ꯈꯨꯔꯨꯝꯖꯔꯤ"]), "mni-mtei");
  assert.equal(resolveTextReplyLanguage("auto", "Explain torque in English", ["Nungairibra?"]), "en");
});
test("legacy voice routing remains unchanged", () => {
  assert.equal(resolveReplyLanguage("auto", "Tell me about Imphal"), "mni");
  assert.equal(resolveReplyLanguage("auto", "What is Meiteilon?"), "mni");
  assert.equal(resolveReplyLanguage("auto", "ꯈꯨꯔꯨꯝꯖꯔꯤ"), "mni-mtei");
});
test("shared contract is script-specific and does not forbid requested translations", () => {
  assert.match(textLanguageContract("mni-mtei"), /Meitei Mayek/);
  assert.match(textLanguageContract("mni"), /Latin letters/);
  assert.match(textLanguageContract("mni"), /Never fabricate/);
  assert.match(textLanguageContract("en"), /translation, quotation, bilingual output/);
  assert.doesNotMatch(textLanguageContract("en"), /MEITEILON QUALITY/);
});
