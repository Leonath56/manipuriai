import test from "node:test";
import assert from "node:assert/strict";
import { validateTrialText, voiceLength } from "../src/lib/voice-trial.ts";

test("voice trial accepts 20 Unicode code points, counting whitespace and punctuation", () => {
  const script = "ꯀ".repeat(17) + " ꯫?";
  assert.equal(voiceLength(script), 20);
  assert.equal(voiceLength("ꯀ😀"), 2);
  assert.doesNotThrow(() => validateTrialText(script));
  assert.throws(() => validateTrialText(script + "ꯀ"), /20 characters/);
});

test("trial checks the whole script including multiple sentences", () => {
  assert.doesNotThrow(() => validateTrialText("ꯈꯨꯔꯨꯝꯖꯔꯤ꯫ ꯊꯥꯒꯠꯆꯔꯤ꯫"));
  assert.throws(() => validateTrialText("ꯀ".repeat(10) + "꯫" + "ꯀ".repeat(10)), /20 characters/);
  for (const invalid of ["", "  ", "hello", "꯫"]) {
    assert.throws(() => validateTrialText(invalid), /Meitei Mayek/);
  }
});
