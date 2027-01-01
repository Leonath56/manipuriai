// Speech only. Ambiguous replies should keep the existing English reader.
const signals = new Set((
  "khurumjari khurumajari thagatchari thagatchei nungairibra nungai kadai kadaida kadaino kari karino karigi karamba karamna kamdouna " +
  "eigi eina eidi nang nangbu nangna nanggi nahak adom adomgi yamna phajana phajei phaba mateng touba touri touge toubiyu " +
  "leiri leiribano leiribra leibra leitre leiba leiraba chatpa chatli lakpa laakpa khangba khangde khanghanbiyu haibiyu haiba haige haibada " +
  "pambadi oiribra oire oiba natte yare yaroi ngasi hayeng matam thabak yumda chaklen chakhao manipurgi marup khullakpa piyu pibiyu " +
  "amuk asi adu aduga adubu amasung maram maramdi makhoi mahak eikhoi nakhoi amadi nattraga natraga mayam mayumda " +
  "eshing ishing ashabada ashabana thakpa utchinbiyu kanba tarabadi louba thadok thadokpa numitta numit khitang khara hairage utkadaba saogatpa chabiyu machi ningthina " +
  "nangonda leitaba leibani oigani oirabadi oiraga oina haibasi haibadi haibani haibadu haibaga haibata haibasini"
).split(" "));

const english = new Set("the a an this that these those and but or to from is are was were be for with in on of you your it its i we can will have has means mean says say words word".split(" "));

function isRomanReply(text: string) {
  const words: string[] = text.toLowerCase().replace(/["“][^"”\n]*["”]|'[^'\n]+'/g, " ").match(/[a-z]+/g) ?? [];
  if (words.length === 1) return /^(khurumjari|khurumajari|thagatchari|nungairibra)$/.test(words[0]);
  const hits = words.filter(w => signals.has(w) || /[a-z]{3,}(?:biyu|ribano|ribra|khre|bani|gani|naba|dagi|bada)$/.test(w));
  const en = words.filter(w => english.has(w)).length;
  if (!hits.some(w => signals.has(w)) || (en && en >= hits.length)) return false;
  return (new Set(hits).size >= 2 && hits.length * 10 >= words.length)
    || (hits.length === 1 && !en && words.length <= 6 && /\b(?:ei|gi|da|na|ni|oi|yaba|thum|louba|thak|muk)\b/i.test(text));
}

// Pronunciation hints override approximate spelling rules for loanwords.
const hints = new Map(Object.entries({
  khurumjari: "ꯈꯨꯔꯨꯝꯖꯔꯤ", thagatchari: "ꯊꯥꯒꯠꯆꯔꯤ", nahak: "ꯅꯍꯥꯛ",
  karamna: "ꯀꯔꯝꯅꯥ", leiribano: "ꯂꯩꯔꯤꯕꯅꯣ", eina: "ꯑꯩꯅꯥ", eigi: "ꯑꯩꯒꯤ",
  ngasi: "ꯉꯁꯤ", yamna: "ꯌꯥꯝꯅꯥ", touba: "ꯇꯧꯕꯥ", amadi: "ꯑꯃꯗꯤ",
  eshing: "ꯏꯁꯤꯡ", ishing: "ꯏꯁꯤꯡ", da: "ꯗ", gi: "ꯒꯤ", na: "ꯅ",
  doctor: "ꯗꯣꯛꯇꯔ", tonsil: "ꯇꯣꯟꯁꯤꯜ", tonsillitis: "ꯇꯣꯟꯁꯤꯂꯥꯏꯇꯤꯁ",
  throat: "ꯊ꯭ꯔꯣꯠ", pain: "ꯄꯦꯟ", swelling: "ꯁ꯭ꯋꯦꯂꯤꯡ", gargle: "ꯒꯥꯔꯒꯜ",
  warm: "ꯋꯥꯔꯝ", water: "ꯋꯥꯇꯔ", honey: "ꯍꯅꯤ", ginger: "ꯖꯤꯟꯖꯔ", tea: "ꯇꯤ",
  cold: "ꯀꯣꯜꯗ", drinks: "ꯗ꯭ꯔꯤꯡꯛꯁ", ice: "ꯑꯥꯏꯁ", cream: "ꯀ꯭ꯔꯤꯝ", spicy: "ꯁ꯭ꯄꯥꯏꯁꯤ",
  voice: "ꯚꯣꯏꯁ", rest: "ꯔꯦꯁ꯭ꯠ", relief: "ꯔꯤꯂꯤꯐ", fever: "ꯐꯤꯚꯔ",
  paracetamol: "ꯄꯦꯔꯥꯁꯤꯇꯥꯃꯣꯜ", infection: "ꯏꯟꯐꯦꯛꯁꯟ", bacterial: "ꯕꯦꯛꯇꯦꯔꯤꯌꯦꯜ",
  antibiotics: "ꯑꯦꯟꯇꯤꯕꯥꯌꯣꯇꯤꯛꯁ", direct: "ꯗꯥꯏꯔꯦꯛꯠ", ai: "ꯑꯦ ꯑꯥꯏ",
  computer: "ꯀꯝꯄꯨꯇꯔ", mobile: "ꯃꯣꯕꯥꯏꯜ", phone: "ꯐꯣꯟ", capital: "ꯀꯦꯄꯤꯇꯜ",
}));

const initial: Record<string,string> = {
  k:"ꯀ", c:"ꯀ", q:"ꯀ", s:"ꯁ", sh:"ꯁ", z:"ꯖ", l:"ꯂ", m:"ꯃ", p:"ꯄ", n:"ꯅ", ch:"ꯆ",
  t:"ꯇ", kh:"ꯈ", ng:"ꯉ", th:"ꯊ", w:"ꯋ", y:"ꯌ", h:"ꯍ", ph:"ꯐ", f:"ꯐ", g:"ꯒ",
  jh:"ꯓ", r:"ꯔ", b:"ꯕ", j:"ꯖ", d:"ꯗ", gh:"ꯘ", dh:"ꯙ", bh:"ꯚ", v:"ꯚ", x:"ꯛꯁ",
};
const final: Record<string,string> = {k:"ꯛ",l:"ꯜ",m:"ꯝ",p:"ꯞ",n:"ꯟ",t:"ꯠ",ng:"ꯡ"};
const vowels: Record<string,string> = {a:"ꯥ",aa:"ꯥ",i:"ꯤ",ee:"ꯤ",e:"ꯦ",ei:"ꯩ",ai:"ꯩ",o:"ꯣ",ou:"ꯧ",u:"ꯨ",oo:"ꯨ"};

function pronounce(raw: string) {
  const word = raw.toLowerCase();
  const hint = hints.get(word);
  if (hint) return hint;
  const units: string[] = word.match(/ng|[cstpkjgbd]h|aa|ee|ei|ai|ou|oo|./g) ?? [];
  return units.map((u,i) => {
    const next = units[i+1];
    if (vowels[u]) {
      const attached = i > 0 && initial[units[i-1]];
      if (!attached && u === "i") return "ꯏ";
      if (!attached && u === "u") return "ꯎ";
      const inherent = u === "a" && (!i || (next && !vowels[next]));
      return (attached ? "" : "ꯑ") + (inherent ? "" : vowels[u]);
    }
    return i > 0 && vowels[units[i-1]] && !vowels[next] && final[u] ? final[u] : initial[u];
  }).join("");
}

/** null leaves the original message on the existing reader. */
export function romanSpeech(content: string): string | null {
  const text = content.replace(/```[\s\S]*?```|`[^`\n]*`/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/https?:\/\/\S+/g, " ");
  if (!isRomanReply(text)) return null;
  return text.replace(/[a-z]+/gi, pronounce);
}
