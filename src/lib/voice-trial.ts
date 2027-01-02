export const FREE_VOICE_CHARACTERS = 20;
export const voiceLength = (text: string) => Array.from(text).length;

export function validateTrialText(text: string) {
  if (voiceLength(text) > FREE_VOICE_CHARACTERS) {
    throw new Error("Use 20 characters or fewer for a free generation.");
  }
  if (!/[ꯀ-ꯚꫠ-ꫪ]/u.test(text)) throw new Error("Enter text in Meitei Mayek.");
}
