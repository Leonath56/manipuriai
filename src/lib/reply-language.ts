/**
 * Reply-language detection for "auto" mode, shared by the signed-in chat and
 * the public trial route.
 *
 * The earlier version only recognised ~45 hand-listed Meiteilon words and sent
 * everything else down the English contract, so ordinary romanized sentences
 * ("Manipur gi capital kadaida?") came back in English. This app is Meiteilon
 * first, so the default flips the other way: English is chosen only when the
 * message actually looks like English.
 */

export type ReplyLanguage = "mni" | "mni-mtei" | "en";

/** Meetei Mayek (U+ABC0–ABFF) and its extensions (U+AAE0–AAFF). */
const MEITEI_MAYEK_REGEX = /[\u{ABC0}-\u{ABFF}\u{AAE0}-\u{AAFF}]/u;

/** High-confidence romanized Meiteilon vocabulary. */
const MEITEILON_WORDS =
  /\b(khurumjari|nungairibra|nungai|kadai|kadaida|kadaino|kari|karino|karigi|karamba|kamdouna|eigi|eina|eidi|ei|nang|nangbu|nangna|nanggi|nahak|adom|adomgi|yamna|phajana|phajei|phaba|thagatchari|mateng|touba|touri|touge|toubiyu|leiri|leibra|leitre|leiba|chatpa|chatli|lakpa|laakpa|khangba|khangde|khanghanbiyu|haibiyu|haiba|haige|haibada|pambadi|oiribra|oire|oiba|natte|hoi|yare|yaroi|ngasi|hayeng|matam|thabak|yumda|imphal|chaklen|chakhao|manipurgi|meiteilon|marup|khullakpa|piyu|pibiyu|amuk|asi|adu|aduga|adubu|amasung|maram|maramdi|makhoi|mahak|eikhoi|nakhoi)\b/i;

/**
 * Meiteilon morphology: attached case markers and verb endings. These catch the
 * long tail of vocabulary the word list can never cover ("capital-gi", "-da",
 * "-dagi", "-bani"). Requires a stem so short English words don't match.
 */
const MEITEILON_SUFFIXES =
  /\b[a-z]{3,}(gi|da|ta|dagi|tagi|bu|pu|ni|bani|paani|bani|gani|khre|khini|lammi|nabagi|bagi|bada|naba|hanbiyu|jari|jage|jaba|birou|biyu|lakpa|ningi)\b/i;

/** Everyday English function words — a real English sentence has some. */
const ENGLISH_WORDS =
  /\b(the|is|are|was|were|be|been|what|which|who|whom|when|where|why|how|can|could|should|would|will|shall|do|does|did|please|thanks|thank|hello|hey|hi|ok|okay|yes|sorry|and|or|but|of|to|in|on|for|with|from|about|this|that|these|those|there|here|you|your|my|me|i|we|our|they|their|it|its|have|has|had|need|want|make|write|explain|tell|give|show|help|create|generate|between|difference|meaning|translate)\b/i;

/**
 * Decide the reply language for a message when the user left the selector on
 * "auto". Detection is ordered by confidence:
 *
 * 1. Meitei Mayek script always wins.
 * 2. A strong Meiteilon vocabulary match wins — the word list rarely false-fires.
 * 3. English function words win next. This runs BEFORE the suffix check because
 *    suffixes alone false-fire on ordinary English ("agenda", "pasta", "delta").
 * 4. Suffix/morphology alone counts only when no English signal is present — it
 *    catches short romanized Meiteilon phrases like "chatlibra" or "irang-gi".
 * 5. A message with no signal at all (e.g. a single-term query like
 *    "photosynthesis") defaults to Meiteilon — this app is Manipuri-first, so
 *    the safe default is romanized Meiteilon, not English.
 */
export function detectReplyLanguage(message: string): ReplyLanguage {
  if (MEITEI_MAYEK_REGEX.test(message)) return "mni-mtei";

  if (MEITEILON_WORDS.test(message)) return "mni";

  const hasEnglish = ENGLISH_WORDS.test(message);
  if (hasEnglish) return "en";

  if (MEITEILON_SUFFIXES.test(message)) return "mni";

  return "mni";
}

/** Applies the user's explicit choice, falling back to detection on "auto". */
export function resolveReplyLanguage(
  language: "auto" | ReplyLanguage,
  message: string,
): ReplyLanguage {
  return language === "auto" ? detectReplyLanguage(message) : language;
}

// The legacy resolver above remains unchanged for voice. Text chat can use its
// existing server-verified conversation history and honor the actual requested
// output language instead of mistaking the topic or quoted text for the reply.
const TEXT_NATIVE_WORDS = new RegExp(MEITEILON_WORDS.source.replace('|imphal', '').replace('|meiteilon', ''), 'i');
const LOOKUP_FRAME = /^(?:please\s+)?(?:what does|what do(?:es)?\s+.+\s+mean|what is the meaning of|meaning of|define|how do you pronounce)\b/i;
const ENGLISH_FRAME = /^(?:please\s+)?(?:what|why|when|where|who|which|how|explain|describe|translate|write|tell|give|show|compare|summari[sz]e|can you|could you|would you|i want|i need)\b/i;
const FOLLOW_UP = /^(?:ok(?:ay)?|yes|no|next|continue|go on|more|again|explain more|tell me more|thanks?|thank you|hmm|mm|\s*)[\s.!?…]*$/i;
const TARGET = String.raw`(?:(?:manipuri|meiteilon)\s+(?:in|using)\s+(?:meitei|meetei)\s+mayek|meitei\s+mayek|meetei\s+mayek|roman(?:ized|ised)?(?:\s+(?:manipuri|meiteilon))?|latin(?:\s+(?:script|letters))?|english|manipuri|meiteilon|meitei(?:lon)?)`;
const TARGET_REQUEST = new RegExp(`\\b(?:reply|respond|answer|explain|write|say|speak|output)\\b[^.!?\\n]{0,160}?\\b(?:in|using)\\s+(${TARGET})\\b|\\b(?:translate|convert|transliterate)\\b[^.!?\\n]{0,240}?\\b(?:into|to)\\s+(${TARGET})\\b|^\\s*(?:in|using)\\s+(${TARGET})(?:\\s+please)?[\\s.!?]*$`, 'i');

function analysisText(message: string): string {
  // Literal examples, code, URLs, and quotes are not language instructions.
  // Keep the full user turn untouched for the model itself.
  const stripped = message
    .replace(/```[\s\S]*?```|`[^`\n]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|(^|\s)'[^'\n]+'(?=\s|[.,!?;:]|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped;
}

function explicitTextTarget(text: string): ReplyLanguage | null {
  const match = TARGET_REQUEST.exec(text);
  if (!match) return null;
  const target = (match[1] || match[2] || match[3]).toLowerCase();
  if (target === 'english') return 'en';
  if (/mayek/.test(target)) return 'mni-mtei';
  return 'mni';
}

function detectTextLanguage(message: string): ReplyLanguage {
  const text = analysisText(message);
  const requested = explicitTextTarget(text);
  if (requested) return requested;
  // An English dictionary question about a Meiteilon example (even a Mayek
  // example) asks for an explanation, not a reply in the quoted language.
  if (LOOKUP_FRAME.test(text)) return 'en';
  if (MEITEI_MAYEK_REGEX.test(text)) return 'mni-mtei';
  if (TEXT_NATIVE_WORDS.test(text)) return 'mni';
  // Topic words like Imphal, Meiteilon, Manipuri are not language evidence.
  if (ENGLISH_FRAME.test(text) || ENGLISH_WORDS.test(text)) return 'en';
  return 'mni';
}

/** No provider call: only examine the current text and, for a short follow-up,
 * the latest substantive user turn from existing authenticated/trial history.
 * `priorUserMessages` is chronological (oldest first), bounded by the caller. */
export function resolveTextReplyLanguage(
  language: 'auto' | ReplyLanguage,
  message: string,
  priorUserMessages: readonly string[] = [],
): ReplyLanguage {
  if (language !== 'auto') return language;
  if (FOLLOW_UP.test(message.trim())) {
    for (let i = priorUserMessages.length - 1; i >= Math.max(0, priorUserMessages.length - 6); i--) {
      const prior = analysisText(priorUserMessages[i]);
      if (prior && !FOLLOW_UP.test(prior)) return detectTextLanguage(prior);
    }
  }
  return detectTextLanguage(message);
}

// One shared compact language contract for text only. Do not hard-rewrite the
// output: corrections should never alter quoted text, a code identifier, or a
// word the user explicitly wants explained. No extra model pass is necessary.
const TEXT_MEITEILON_QUALITY = `
MEITEILON QUALITY
- Understand the intended meaning first. Write contemporary, idiomatic Meiteilon in natural clause order (usually subject-object-verb), not a word-by-word English translation. Use short sentences; keep register and pronouns consistent with the user's formality.
- Choose case/possessive markers, negation, tense/aspect and question endings for the actual grammatical role. Do not mechanically append suffixes or invent words. Preserve meaningful distinctions such as respectful adom versus informal nang, and current, completed and future actions. Use established everyday forms when appropriate (e.g. khurumjari for a greeting, eigi for my, karigi for why); do not force them into every reply.
- Avoid inserting Bengali/Hindi words just to fill missing vocabulary. Use established Meiteilon expressions, a simple paraphrase or familiar English technical terms when more natural. Never fabricate a dictionary meaning, spelling or grammar rule; say when unsure and ask one concise clarifying question if necessary.
- Respect the user's natural Roman spelling or code-mixing; do not treat every variation as an error. If asked to correct grammar, explain only the real correction without changing meaning. Preserve names, quantities, quoted text, code, URLs and formulas exactly.
- Before responding, check meaning, grammar, naturalness and requested script; silently revise awkward literal translations. Do not show this check or add a second translation unless asked.`;

export function textLanguageContract(language: ReplyLanguage): string {
  const taskException = 'Honor the requested translation, quotation, bilingual output or transliteration as task content even if its language differs from the surrounding reply.';
  if (language === 'en') {
    return `\n\n# LANGUAGE CONTRACT — ENGLISH\nAnswer in natural English. Do not add unrelated Manipuri greetings or fillers. ${taskException}`;
  }
  const script = language === 'mni-mtei'
    ? 'Reply in natural Meiteilon in Meitei Mayek. Use the script for prose; do not preface with a Roman transliteration. Keep exact non-Meiteilon names, code and numbers as needed.'
    : 'Reply in natural Romanized Meiteilon in Latin letters. Match the user’s informal spelling when clear and avoid inconsistent romanization. Keep familiar English terms only when they fit natural code-mixing.';
  return `\n\n# LANGUAGE CONTRACT — ${language === 'mni-mtei' ? 'MEITEI MAYEK' : 'ROMANIZED MEITEILON'}\n${script}\n${taskException}\n${TEXT_MEITEILON_QUALITY}`;
}
